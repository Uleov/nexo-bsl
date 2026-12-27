import { loadSupport, metadataId } from './supportRules';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import yaml from 'js-yaml';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { XMLParser } from 'fast-xml-parser';
import {
  CategorySummary,
  CodeSearchMatch,
  ExtensionListEntry,
  IndexedObject,
  MetadataAttributeProps,
  MetadataCategoryKey,
  ObjectDetails,
  ProjectInfo,
  ProjectSymbolEntry,
  SourceSetInfo,
} from './types';
import { format1CType } from './typeFormat';
import { buildOrderedXml, parseOrderedXml } from './xmlUtils';

const execFileAsync = promisify(execFile);

export const METADATA_CATEGORIES: { key: MetadataCategoryKey; label: string }[] = [
  // Общие
  { key: 'Subsystems', label: 'Подсистемы' },
  { key: 'CommonModules', label: 'Общие модули' },
  { key: 'SessionParameters', label: 'Параметры сеанса' },
  { key: 'Roles', label: 'Роли' },
  { key: 'CommonAttributes', label: 'Общие реквизиты' },
  { key: 'ExchangePlans', label: 'Планы обмена' },
  { key: 'FilterCriteria', label: 'Критерии отбора' },
  { key: 'EventSubscriptions', label: 'Подписки на события' },
  { key: 'ScheduledJobs', label: 'Регламентные задания' },
  { key: 'Bots', label: 'Боты' },
  { key: 'FunctionalOptions', label: 'Функциональные опции' },
  { key: 'FunctionalOptionsParameters', label: 'Параметры функциональных опций' },
  { key: 'DefinedTypes', label: 'Определяемые типы' },
  { key: 'SettingsStorages', label: 'Хранилища настроек' },
  { key: 'CommonCommands', label: 'Общие команды' },
  { key: 'CommandGroups', label: 'Группы команд' },
  { key: 'CommonForms', label: 'Общие формы' },
  { key: 'CommonTemplates', label: 'Общие макеты' },
  { key: 'CommonPictures', label: 'Общие картинки' },
  { key: 'XDTOPackages', label: 'XDTO-пакеты' },
  { key: 'WebServices', label: 'Web-сервисы' },
  { key: 'HTTPServices', label: 'HTTP-сервисы' },
  { key: 'WSReferences', label: 'WS-ссылки' },
  { key: 'WebSocketClients', label: 'WebSocket-клиенты' },
  { key: 'IntegrationServices', label: 'Сервисы интеграции' },
  { key: 'PaletteColors', label: 'Цвета палитры' },
  { key: 'StyleItems', label: 'Элементы стиля' },
  { key: 'Styles', label: 'Стили' },
  { key: 'Languages', label: 'Языки' },
  // Основные разделы
  { key: 'Constants', label: 'Константы' },
  { key: 'Catalogs', label: 'Справочники' },
  { key: 'Documents', label: 'Документы' },
  { key: 'DocumentJournals', label: 'Журналы документов' },
  { key: 'Enums', label: 'Перечисления' },
  { key: 'Reports', label: 'Отчеты' },
  { key: 'DataProcessors', label: 'Обработки' },
  { key: 'ChartsOfCharacteristicTypes', label: 'Планы видов характеристик' },
  { key: 'ChartsOfAccounts', label: 'Планы счетов' },
  { key: 'ChartsOfCalculationTypes', label: 'Планы видов расчета' },
  { key: 'InformationRegisters', label: 'Регистры сведений' },
  { key: 'AccumulationRegisters', label: 'Регистры накопления' },
  { key: 'AccountingRegisters', label: 'Регистры бухгалтерии' },
  { key: 'CalculationRegisters', label: 'Регистры расчета' },
  { key: 'BusinessProcesses', label: 'Бизнес-процессы' },
  { key: 'Tasks', label: 'Задачи' },
  { key: 'ExternalDataSources', label: 'Внешние источники данных' },
];

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  isArray: (name) =>
    [
      'Dimension',
      'Resource',
      'Attribute',
      'EnumValue',
      'TabularSection',
      'Form',
      'Command',
      'Template',
      'URLTemplate',
      'Method',
      'Operation',
      'Parameter',
      'IntegrationServiceChannel',
      'Column',
      'AccountingFlag',
      'ExtDimensionAccountingFlag',
      'AddressingAttribute',
      'Subsystem',
      'Item',
      'item',
      'Type',
      'ContainedObject',
    ].includes(name),
});

async function exists(p: string): Promise<boolean> {
  try {
    await fsp.access(p);
    return true;
  } catch {
    return false;
  }
}

async function readHead(filePath: string, bytes = 3500): Promise<string> {
  const fh = await fsp.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await fh.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead).toString('utf8');
  } finally {
    await fh.close();
  }
}

function extractTagValue(xmlHead: string, tag: string): string {
  const m = xmlHead.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return m ? m[1].trim() : '';
}

function extractSynonymFromHead(xmlHead: string): string {
  const synBlock = xmlHead.match(/<Synonym>([\s\S]*?)<\/Synonym>/);
  if (!synBlock) return '';
  const ruMatch = synBlock[1].match(
    /<v8:item>\s*<v8:lang>ru<\/v8:lang>\s*<v8:content>([\s\S]*?)<\/v8:content>\s*<\/v8:item>/
  );
  if (ruMatch) return ruMatch[1].trim();
  const anyMatch = synBlock[1].match(/<v8:content>([\s\S]*?)<\/v8:content>/);
  return anyMatch ? anyMatch[1].trim() : '';
}

function extractRuText(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'object' && node !== null) {
    const obj = node as Record<string, unknown>;
    const items = obj.item;
    if (Array.isArray(items)) {
      const ru = items.find((i) => (i as Record<string, unknown>)?.lang === 'ru');
      const target = (ru ?? items[0]) as Record<string, unknown> | undefined;
      if (target && target.content !== undefined) {
        return String(target.content);
      }
    } else if (items && typeof items === 'object') {
      const target = items as Record<string, unknown>;
      if (target.content !== undefined) return String(target.content);
    }
  }
  return '';
}

function extractRawTypes(typeNode: unknown): {
  rawTypes: string[];
  stringLength?: string;
  numberDigits?: string;
  numberFraction?: string;
} {
  const actual = Array.isArray(typeNode) ? typeNode[0] : typeNode;
  if (!actual || typeof actual !== 'object') return { rawTypes: [] };
  const t = actual as Record<string, unknown>;
  const types = t.Type;
  const rawTypes: string[] = [];
  if (Array.isArray(types)) {
    for (const x of types) {
      if (typeof x === 'string') rawTypes.push(x);
      else if (x && typeof x === 'object' && '#text' in (x as Record<string, unknown>)) {
        rawTypes.push(String((x as Record<string, unknown>)['#text']));
      }
    }
  } else if (typeof types === 'string') {
    rawTypes.push(types);
  }
  const sq = t.StringQualifiers as Record<string, unknown> | undefined;
  const nq = t.NumberQualifiers as Record<string, unknown> | undefined;
  return {
    rawTypes,
    stringLength: sq?.Length !== undefined ? String(sq.Length) : undefined,
    numberDigits: nq?.Digits !== undefined ? String(nq.Digits) : undefined,
    numberFraction: nq?.FractionDigits !== undefined ? String(nq.FractionDigits) : undefined,
  };
}

function buildAttrProps(
  rawAttr: unknown,
  objectXmlPath: string,
  isLocked: boolean,
  tabularSectionName?: string
): MetadataAttributeProps | null {
  const rec = rawAttr as Record<string, unknown>;
  const props = rec?.Properties as Record<string, unknown> | undefined;
  if (!props) return null;
  const name = String(props.Name || '');
  const ti = extractRawTypes(props.Type);
  return {
    objectXmlPath,
    tabularSectionName,
    uuid: String(rec['@_uuid'] || ''),
    name,
    synonym: extractRuText(props.Synonym),
    comment: typeof props.Comment === 'string' ? props.Comment : '',
    objectBelonging: typeof props.ObjectBelonging === 'string' ? props.ObjectBelonging : '',
    extendedConfigurationObject:
      typeof props.ExtendedConfigurationObject === 'string' ? props.ExtendedConfigurationObject : '',
    typeText: format1CType(ti.rawTypes, ti.stringLength, ti.numberDigits, ti.numberFraction),
    rawTypes: ti.rawTypes,
    stringLength: ti.stringLength,
    numberDigits: ti.numberDigits,
    numberFraction: ti.numberFraction,
    toolTip: extractRuText(props.ToolTip),
    format: typeof props.Format === 'string' ? props.Format : '',
    editFormat: typeof props.EditFormat === 'string' ? props.EditFormat : '',
    multiLine: props.MultiLine === true || props.MultiLine === 'true',
    passwordMode: props.PasswordMode === true || props.PasswordMode === 'true',
    fillChecking: typeof props.FillChecking === 'string' ? props.FillChecking : 'DontCheck',
    indexing: typeof props.Indexing === 'string' ? props.Indexing : 'DontIndex',
    isLocked,
  };
}

async function getGitBranch(rootPath: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: rootPath,
      timeout: 3000,
    });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

async function checkXmlAdopted(xmlPath: string): Promise<boolean> {
  try {
    let chunk = await readHead(xmlPath, 32768);
    let propsStart = chunk.indexOf('<Properties>');
    if (propsStart === -1) {
      chunk = await fsp.readFile(xmlPath, 'utf8');
      propsStart = chunk.indexOf('<Properties>');
    }
    if (propsStart === -1) return false;
    const propsSlice = chunk.slice(propsStart, propsStart + 1024);
    return /<ObjectBelonging>\s*Adopted\s*<\/ObjectBelonging>/i.test(propsSlice);
  } catch {
    return false;
  }
}

async function parseConfigHeader(absPath: string): Promise<{
  configName: string;
  configSynonym: string;
  vendor: string;
  version: string;
  isSupportLocked: boolean;
  isExtension: boolean;
  rootModules?: SourceSetInfo['rootModules'];
}> {
  const cfgXml = path.join(absPath, 'Configuration.xml');
  if (!(await exists(cfgXml))) {
    return {
      configName: path.basename(absPath),
      configSynonym: path.basename(absPath),
      vendor: '',
      version: '',
      isSupportLocked: false,
      isExtension: false,
    };
  }
  const head = await readHead(cfgXml, 16384);
  const configName = extractTagValue(head, 'Name') || path.basename(absPath);
  const configSynonym = extractSynonymFromHead(head) || configName;
  const vendor = extractTagValue(head, 'Vendor');
  const version = extractTagValue(head, 'Version');
  const isExtension =
    /<ConfigurationExtensionPurpose>/i.test(head) ||
    /<ObjectBelonging>\s*Adopted\s*<\/ObjectBelonging>/i.test(head);
  const support = isExtension ? undefined : await loadSupport(absPath);
  const rootId = metadataId(head);
  const isSupportLocked = support !== undefined && (!support || !rootId || support.has(rootId));
  const extDir = path.join(absPath, 'Ext');
  const files = new Set(await fsp.readdir(extDir).catch(() => [] as string[]));
  const rootModules = [
    ['ManagedApplicationModule.bsl', 'модуль приложения', true],
    ['SessionModule.bsl', 'модуль сеанса', true],
    ['ExternalConnectionModule.bsl', 'модуль внешнего соединения', true],
    ['OrdinaryApplicationModule.bsl', 'модуль обычного приложения', false],
  ]
    .filter(([file, , alwaysShow]) => files.has(file as string) || (Boolean(alwaysShow) && !isSupportLocked))
    .map(([file, label]) => ({ label: label as string, path: path.join(extDir, file as string) }));
  return { configName, configSynonym, vendor, version, isSupportLocked, isExtension, rootModules };
}

// Only inspect the conventional export folders, not the whole repository.
async function exportFolders(dir: string): Promise<string[]> {
  const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
  return [dir, ...entries.filter(e => e.isDirectory() && !e.name.startsWith('.'))
    .map(e => path.join(dir, e.name))];
}

function sourceRoots(root: string): string[] {
  return [root, path.join(root, 'src')];
}

const projectExcludedDirs = new Map<string, string[]>();

function normalizeExcludedPatterns(excludedDirs?: string[]): string[] {
  if (!excludedDirs || excludedDirs.length === 0) return [];
  const out: string[] = [];
  for (const raw of excludedDirs) {
    const cleaned = String(raw || '')
      .trim()
      .replace(/\\/g, '/')
      .replace(/^\/+|\/+$/g, '')
      .toLowerCase();
    if (cleaned && !out.includes(cleaned)) out.push(cleaned);
  }
  return out;
}

export function setProjectExcludedDirs(rootPath: string, excludedDirs?: string[]): void {
  const key = rootPath.toLowerCase();
  const next = normalizeExcludedPatterns(excludedDirs);
  const prev = projectExcludedDirs.get(key) ?? [];
  if (prev.join('|') !== next.join('|')) {
    projectExcludedDirs.set(key, next);
    invalidateSymbolCache(rootPath);
  } else if (!projectExcludedDirs.has(key)) {
    projectExcludedDirs.set(key, next);
  }
}

function getEffectiveExcludedPatterns(rootPath: string, explicit?: string[]): string[] {
  if (explicit !== undefined) return normalizeExcludedPatterns(explicit);
  return projectExcludedDirs.get(rootPath.toLowerCase()) ?? [];
}

function isPathExcluded(rootPath: string, targetPath: string, patterns: string[]): boolean {
  if (patterns.length === 0) return false;
  const rel = path.relative(rootPath, targetPath).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!rel || rel === '.') return false;
  const segments = rel.split('/');
  for (const pat of patterns) {
    if (pat.includes('/')) {
      if (rel === pat || rel.startsWith(`${pat}/`)) return true;
    } else {
      if (segments.includes(pat)) return true;
    }
  }
  return false;
}

export async function openProject(rootPath: string, excludedDirs?: string[]): Promise<ProjectInfo> {
  if (excludedDirs !== undefined) {
    setProjectExcludedDirs(rootPath, excludedDirs);
  }
  const excluded = getEffectiveExcludedPatterns(rootPath, excludedDirs);
  const gitBranch = await getGitBranch(rootPath);
  const yamlPath = path.join(rootPath, 'v8project.yaml');
  const sourceSets: SourceSetInfo[] = [];

  if (await exists(yamlPath)) {
    const raw = await fsp.readFile(yamlPath, 'utf8');
    const parsed = yaml.load(raw) as {
      'source-set'?: { name?: string; type?: string; path?: string }[];
    } | null;
    if (parsed && Array.isArray(parsed['source-set'])) {
      for (const entry of parsed['source-set']) {
        if (!entry.path) continue;
        const absPath = path.resolve(rootPath, entry.path);
        if (isPathExcluded(rootPath, absPath, excluded)) continue;
        if (!(await exists(absPath))) continue;
        const { isExtension, ...header } = await parseConfigHeader(absPath);
        sourceSets.push({
          name: entry.name || entry.path,
          type: entry.type === 'EXTENSION' || isExtension ? 'EXTENSION' : 'CONFIGURATION',
          path: entry.path,
          absPath,
          ...header,
        });
      }
    }
  }

  if (sourceSets.length === 0) {
    const roots = sourceRoots(rootPath);
    const candidates = [...roots, ...roots.map(dir => path.join(dir, 'cf'))];
    for (const c of candidates) {
      if (isPathExcluded(rootPath, c, excluded)) continue;
      if (await exists(path.join(c, 'Configuration.xml'))) {
        const { isExtension, ...header } = await parseConfigHeader(c);
        sourceSets.push({
          name: c === roots[1] ? 'src' : 'main',
          type: isExtension ? 'EXTENSION' : 'CONFIGURATION',
          path: path.relative(rootPath, c) || '.',
          absPath: c,
          ...header,
        });
        break;
      }
    }
    for (const base of roots) {
      const cfeRoot = path.join(base, 'cfe');
      if (isPathExcluded(rootPath, cfeRoot, excluded)) continue;
      for (const dir of await exportFolders(cfeRoot)) {
        if (isPathExcluded(rootPath, dir, excluded)) continue;
        if (!(await exists(path.join(dir, 'Configuration.xml')))) continue;
        const { isExtension, ...header } = await parseConfigHeader(dir);
        const relative = path.relative(rootPath, dir);
        const name = sourceSets.some(ss => ss.name === header.configName) ? relative : header.configName;
        sourceSets.push({ ...header, name, type: 'EXTENSION', path: relative, absPath: dir });
      }
    }
  }

  // Detect unpacked ExternalDataProcessor (.epf) or ExternalReport (.erf) in rootPath and immediate subfolders
  const scanned = new Set<string>();
  const scanDirForExternalXml = async (dirPath: string, relLabel: string) => {
    if (isPathExcluded(rootPath, dirPath, excluded)) return;
    if (scanned.has(dirPath)) return;
    scanned.add(dirPath);
    try {
      const entries = await fsp.readdir(dirPath, { withFileTypes: true });
      for (const e of entries) {
        if (!e.isFile() || !e.name.toLowerCase().endsWith('.xml')) continue;
        if (e.name.toLowerCase() === 'configuration.xml') continue;
        const xmlPath = path.join(dirPath, e.name);
        try {
          const head = await readHead(xmlPath, 4096);
          const isEpf = /<ExternalDataProcessor\b/i.test(head);
          const isErf = /<ExternalReport\b/i.test(head);
          if (isEpf || isErf) {
            const baseName = e.name.slice(0, -4);
            const syn = extractSynonymFromHead(head) || baseName;
            if (!sourceSets.some((s) => s.absPath.toLowerCase() === dirPath.toLowerCase() && s.externalXmlPath === xmlPath)) {
              sourceSets.push({
                name: relLabel === '.' ? baseName : `${relLabel}:${baseName}`,
                type: 'EXTERNAL',
                path: relLabel,
                absPath: dirPath,
                configName: baseName,
                configSynonym: syn,
                vendor: '',
                version: '',
                isSupportLocked: false,
                externalXmlPath: xmlPath,
                externalKind: isErf ? 'erf' : 'epf',
              });
            }
          }
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  };

  await scanDirForExternalXml(rootPath, '.');
  try {
    const topDirs = await fsp.readdir(rootPath, { withFileTypes: true });
    for (const d of topDirs) {
      if (!d.isDirectory() || d.name.startsWith('.') || d.name === 'node_modules') continue;
      const subDir = path.join(rootPath, d.name);
      // Skip standard 1C metadata folders (Catalogs, Documents, etc.)
      if (METADATA_CATEGORIES.some((c) => c.key.toLowerCase() === d.name.toLowerCase())) continue;
      await scanDirForExternalXml(subDir, d.name);
    }
  } catch {
    // ignore
  }

  for (const base of sourceRoots(rootPath)) {
    for (const kind of ['epf', 'erf']) {
      const kindDir = path.join(base, kind);
      if (isPathExcluded(rootPath, kindDir, excluded)) continue;
      for (const dir of await exportFolders(kindDir)) {
        if (isPathExcluded(rootPath, dir, excluded)) continue;
        await scanDirForExternalXml(dir, path.relative(rootPath, dir));
      }
    }
  }

  const rootEntries = await fsp.readdir(rootPath, { withFileTypes: true });
  const rootFiles = rootEntries
    .filter((e) => !e.name.startsWith('.git'))
    .map((e) => ({
      name: e.name,
      path: path.join(rootPath, e.name),
      isDir: e.isDirectory(),
    }))
    .sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name, 'ru'));

  return {
    rootPath,
    gitBranch,
    sourceSets,
    rootFiles,
  };
}

function humanizeCamelCase(name: string): string {
  return name.replace(/([а-яёa-z0-9])([А-ЯЁA-Z])/g, '$1 $2');
}

const CATEGORY_TO_SINGULAR: Record<MetadataCategoryKey, string> = {
  Subsystems: 'Subsystem',
  CommonModules: 'CommonModule',
  SessionParameters: 'SessionParameter',
  Roles: 'Role',
  CommonAttributes: 'CommonAttribute',
  ExchangePlans: 'ExchangePlan',
  FilterCriteria: 'FilterCriterion',
  EventSubscriptions: 'EventSubscription',
  ScheduledJobs: 'ScheduledJob',
  Bots: 'Bot',
  FunctionalOptions: 'FunctionalOption',
  FunctionalOptionsParameters: 'FunctionalOptionsParameter',
  DefinedTypes: 'DefinedType',
  SettingsStorages: 'SettingsStorage',
  CommonCommands: 'CommonCommand',
  CommandGroups: 'CommandGroup',
  CommonForms: 'CommonForm',
  CommonTemplates: 'CommonTemplate',
  CommonPictures: 'CommonPicture',
  XDTOPackages: 'XDTOPackage',
  WebServices: 'WebService',
  HTTPServices: 'HTTPService',
  WSReferences: 'WSReference',
  WebSocketClients: 'WebSocketClient',
  IntegrationServices: 'IntegrationService',
  PaletteColors: 'PaletteColor',
  StyleItems: 'StyleItem',
  Styles: 'Style',
  Languages: 'Language',
  Constants: 'Constant',
  Catalogs: 'Catalog',
  Documents: 'Document',
  DocumentJournals: 'DocumentJournal',
  Enums: 'Enum',
  Reports: 'Report',
  DataProcessors: 'DataProcessor',
  ChartsOfCharacteristicTypes: 'ChartOfCharacteristicTypes',
  ChartsOfAccounts: 'ChartOfAccounts',
  ChartsOfCalculationTypes: 'ChartOfCalculationTypes',
  InformationRegisters: 'InformationRegister',
  AccumulationRegisters: 'AccumulationRegister',
  AccountingRegisters: 'AccountingRegister',
  CalculationRegisters: 'CalculationRegister',
  BusinessProcesses: 'BusinessProcess',
  Tasks: 'Task',
  ExternalDataSources: 'ExternalDataSource',
};

const treeIndexMemCache = new Map<string, { stamp: string; categories: CategorySummary[] }>();

function getTreeCacheFilePath(sourceSetKey: string): string | null {
  if (!symbolCacheDir) return null;
  const hash = crypto.createHash('sha1').update(sourceSetKey).digest('hex').slice(0, 16);
  return path.join(symbolCacheDir, `tree_${hash}.json`);
}

async function statSig(p: string): Promise<string> {
  try {
    const st = await fsp.stat(p);
    return `${Math.trunc(st.mtimeMs)}:${st.size}`;
  } catch {
    return '';
  }
}

async function computeSourceSetStamp(sourceSet: SourceSetInfo): Promise<string> {
  const keyFiles = [
    path.join(sourceSet.absPath, 'Configuration.xml'),
    path.join(sourceSet.absPath, 'ConfigDumpInfo.xml'),
    path.join(sourceSet.absPath, 'Ext', 'ParentConfigurations.bin'),
  ];
  const catDirs = METADATA_CATEGORIES.map((c) => path.join(sourceSet.absPath, c.key));
  const [fileSigs, dirSigs] = await Promise.all([
    Promise.all(keyFiles.map(statSig)),
    Promise.all(catDirs.map(statSig)),
  ]);
  return `${sourceSet.type}|${sourceSet.name}|${sourceSet.isSupportLocked ? 1 : 0}|${fileSigs.join(',')}|${dirSigs.join(',')}`;
}

async function loadConfigDumpUuids(absPath: string): Promise<Map<string, string> | null> {
  try {
    const raw = await fsp.readFile(path.join(absPath, 'ConfigDumpInfo.xml'), 'utf8');
    const map = new Map<string, string>();
    // Match top-level metadata items like: <Metadata name="Catalog.Номенклатура" id="uuid" .../>
    // Attribute order can vary, so match both name-before-id and id-before-name.
    const rx = /<Metadata\b([^>]+?)\/?>/g;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(raw)) !== null) {
      const attrs = m[1];
      const nameMatch = attrs.match(/\bname="([^"]+)"/);
      if (!nameMatch) continue;
      const fullName = nameMatch[1];
      const dotIdx = fullName.indexOf('.');
      // Only top-level "Type.Name" entries (skip nested "Type.Name.Form.X" etc.)
      if (dotIdx <= 0 || fullName.indexOf('.', dotIdx + 1) !== -1) continue;
      const idMatch = attrs.match(/\bid="([0-9a-f-]{36})"/i);
      if (idMatch) {
        map.set(fullName.toLowerCase(), idMatch[1].toLowerCase());
      }
    }
    return map.size > 0 ? map : null;
  } catch {
    return null;
  }
}

export async function indexSourceSet(sourceSet: SourceSetInfo): Promise<CategorySummary[]> {
  if (sourceSet.type === 'EXTERNAL' && sourceSet.externalXmlPath) {
    const isErf = sourceSet.externalKind === 'erf';
    const catKey: MetadataCategoryKey = isErf ? 'Reports' : 'DataProcessors';
    const catLabel = isErf ? 'Внешний отчёт (ERF)' : 'Внешняя обработка (EPF)';
    const baseName = path.basename(sourceSet.externalXmlPath, '.xml');
    const obj: IndexedObject = {
      id: `${sourceSet.name}:${catKey}.${baseName}`,
      sourceSetName: sourceSet.name,
      category: catKey,
      categoryLabel: catLabel,
      name: baseName,
      synonym: sourceSet.configSynonym || humanizeCamelCase(baseName),
      xmlPath: sourceSet.externalXmlPath,
      dirPath: path.join(sourceSet.absPath, baseName),
      isLocked: false,
      isAdopted: false,
    };
    return [
      {
        key: catKey,
        label: catLabel,
        objects: [obj],
      },
    ];
  }

  const cacheKey = `${sourceSet.type}:${sourceSet.name}:${sourceSet.absPath.toLowerCase()}`;
  const stamp = await computeSourceSetStamp(sourceSet);

  // 1. In-memory cache hit
  const memHit = treeIndexMemCache.get(cacheKey);
  if (memHit && memHit.stamp === stamp) {
    return memHit.categories;
  }

  // 2. Persistent disk cache hit (instant restart for large configs like KA 2 / ERP)
  const cacheFile = getTreeCacheFilePath(cacheKey);
  if (cacheFile) {
    try {
      const raw = await fsp.readFile(cacheFile, 'utf8');
      const parsed = JSON.parse(raw) as { version?: number; stamp?: string; categories?: CategorySummary[] };
      if (parsed?.version === 1 && parsed.stamp === stamp && Array.isArray(parsed.categories)) {
        treeIndexMemCache.set(cacheKey, { stamp, categories: parsed.categories });
        return parsed.categories;
      }
    } catch {
      // cache miss
    }
  }

  const results: CategorySummary[] = [];

  await Promise.all(
    METADATA_CATEGORIES.map(async (cat) => {
      const catDir = path.join(sourceSet.absPath, cat.key);
      let objects: IndexedObject[] = [];
      if (await exists(catDir)) {
        const entries = await fsp.readdir(catDir, { withFileTypes: true });
        const xmlFiles = entries.filter((e) => e.isFile() && e.name.endsWith('.xml'));
        objects = await Promise.all(
          xmlFiles.map(async (f) => {
            const baseName = f.name.slice(0, -4);
            const xmlPath = path.join(catDir, f.name);
            const isAdopted =
              sourceSet.type === 'EXTENSION' ? await checkXmlAdopted(xmlPath) : false;
            return {
              id: `${sourceSet.name}:${cat.key}.${baseName}`,
              sourceSetName: sourceSet.name,
              category: cat.key,
              categoryLabel: cat.label,
              name: baseName,
              synonym: humanizeCamelCase(baseName),
              xmlPath,
              dirPath: path.join(catDir, baseName),
              isLocked: sourceSet.isSupportLocked,
              isAdopted,
            } satisfies IndexedObject;
          })
        );
        objects.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      }

      results.push({
        key: cat.key,
        label: cat.label,
        objects,
      });
    })
  );

  if (sourceSet.type === 'CONFIGURATION') {
    const [support, dumpUuids] = await Promise.all([
      loadSupport(sourceSet.absPath),
      loadConfigDumpUuids(sourceSet.absPath),
    ]);
    const objects = results.flatMap(category => category.objects);
    if (support === null) {
      for (const obj of objects) obj.isLocked = true;
    } else if (support) {
      const fallbackObjs: IndexedObject[] = [];
      for (const obj of objects) {
        const singular = CATEGORY_TO_SINGULAR[obj.category];
        const fastId = dumpUuids && singular ? dumpUuids.get(`${singular}.${obj.name}`.toLowerCase()) : undefined;
        if (fastId) {
          obj.isLocked = support.has(fastId);
        } else {
          fallbackObjs.push(obj);
        }
      }
      // Only read individual XML headers for objects missing from ConfigDumpInfo.xml
      if (fallbackObjs.length > 0) {
        let next = 0;
        const worker = async () => {
          while (next < fallbackObjs.length) {
            const obj = fallbackObjs[next++];
            const head = await readHead(obj.xmlPath, 4096).catch(() => '');
            const id = metadataId(head);
            obj.isLocked = !id || support.has(id);
          }
        };
        await Promise.all(Array.from({ length: Math.min(24, fallbackObjs.length) }, worker));
      }
    }
  }

  const orderMap = new Map(METADATA_CATEGORIES.map((c, idx) => [c.key, idx]));
  results.sort((a, b) => (orderMap.get(a.key) ?? 999) - (orderMap.get(b.key) ?? 999));

  treeIndexMemCache.set(cacheKey, { stamp, categories: results });
  if (cacheFile && symbolCacheDir) {
    void fsp
      .mkdir(symbolCacheDir, { recursive: true })
      .then(() =>
        fsp.writeFile(
          cacheFile,
          JSON.stringify({ version: 1, stamp, updatedAt: Date.now(), categories: results }),
          'utf8'
        )
      )
      .catch(() => {});
  }

  return results;
}

export async function loadObjectDetails(obj: IndexedObject): Promise<ObjectDetails> {
  const details: ObjectDetails = {
    objectId: obj.id,
    dimensions: [],
    resources: [],
    attributes: [],
    enumValues: [],
    tabularSections: [],
    forms: [],
    commands: [],
    templates: [],
    modules: [],
  };

  // Parse object XML for attributes, tabular sections, forms, commands, templates
  try {
    const rawXml = await fsp.readFile(obj.xmlPath, 'utf8');
    const parsed = xmlParser.parse(rawXml) as {
      MetaDataObject?: Record<string, unknown>;
    };
    const mdo = parsed?.MetaDataObject;
    if (mdo) {
      const rootKey = Object.keys(mdo).find((k) => !k.startsWith('@_'));
      const node = rootKey ? (mdo[rootKey] as Record<string, unknown>) : undefined;
      const rootProps = node?.Properties as Record<string, unknown> | undefined;
      if (typeof rootProps?.ObjectBelonging === 'string') {
        details.objectBelonging = rootProps.ObjectBelonging;
      }
      const childObjects = node?.ChildObjects as Record<string, unknown> | undefined;

      if (childObjects) {
        const enumVals = Array.isArray(childObjects.EnumValue) ? childObjects.EnumValue : [];
        for (const ev of enumVals) {
          const props = (ev as Record<string, unknown>)?.Properties as Record<string, unknown> | undefined;
          const evName = String(props?.Name || '');
          if (evName) {
            details.enumValues!.push({
              name: evName,
              synonym: extractRuText(props?.Synonym) || evName,
              isAdopted: props?.ObjectBelonging === 'Adopted',
            });
          }
        }
        const dims = Array.isArray(childObjects.Dimension) ? childObjects.Dimension : [];
        for (const d of dims) {
          const built = buildAttrProps(d, obj.xmlPath, obj.isLocked);
          if (built) details.dimensions.push(built);
        }

        const ress = Array.isArray(childObjects.Resource) ? childObjects.Resource : [];
        for (const r of ress) {
          const built = buildAttrProps(r, obj.xmlPath, obj.isLocked);
          if (built) details.resources.push(built);
        }

        const attrs = Array.isArray(childObjects.Attribute) ? childObjects.Attribute : [];
        for (const a of attrs) {
          const built = buildAttrProps(a, obj.xmlPath, obj.isLocked);
          if (built) details.attributes.push(built);
        }

        const tabs = Array.isArray(childObjects.TabularSection) ? childObjects.TabularSection : [];
        for (const t of tabs) {
          const tObj = t as Record<string, unknown>;
          const props = tObj.Properties as Record<string, unknown> | undefined;
          const tName = String(props?.Name || '');
          const tChildren = tObj.ChildObjects as Record<string, unknown> | undefined;
          const tAttrsRaw = Array.isArray(tChildren?.Attribute) ? tChildren.Attribute : [];
          const tAttrs: MetadataAttributeProps[] = [];
          for (const ta of tAttrsRaw) {
            const built = buildAttrProps(ta, obj.xmlPath, obj.isLocked, tName);
            if (built) tAttrs.push(built);
          }
          details.tabularSections.push({
            name: tName,
            synonym: extractRuText(props?.Synonym) || tName,
            isAdopted: props?.ObjectBelonging === 'Adopted',
            attributes: tAttrs,
          });
        }

        const cmds = Array.isArray(childObjects.Command) ? childObjects.Command : [];
        for (const c of cmds) {
          const props = (c as Record<string, unknown>)?.Properties as Record<string, unknown> | undefined;
          const cName = String(props?.Name || '');
          const cmdModPath = path.join(obj.dirPath, 'Commands', cName, 'Ext', 'CommandModule.bsl');
          details.commands.push({
            name: cName,
            synonym: extractRuText(props?.Synonym) || cName,
            modulePath: (await exists(cmdModPath)) ? cmdModPath : undefined,
            isAdopted: props?.ObjectBelonging === 'Adopted',
          });
        }

        const tpls = Array.isArray(childObjects.Template) ? childObjects.Template : [];
        for (const tpl of tpls) {
          const tName = typeof tpl === 'string' ? tpl : String((tpl as Record<string, unknown>)?.Properties ? ((tpl as Record<string, unknown>).Properties as Record<string, unknown>).Name : '');
          if (tName) {
            let isAdopted = false;
            const tplMetaXml = path.join(obj.dirPath, 'Templates', `${tName}.xml`);
            if (await exists(tplMetaXml)) {
              isAdopted = await checkXmlAdopted(tplMetaXml);
            }
            const tplCandidates = [
              path.join(obj.dirPath, 'Templates', tName, 'Ext', 'Template.xml'),
              path.join(obj.dirPath, 'Templates', tName, 'Ext', 'Template.txt'),
              path.join(obj.dirPath, 'Templates', tName, 'Ext', 'Template.html'),
              tplMetaXml,
            ];
            let filePath: string | undefined;
            for (const cand of tplCandidates) {
              if (await exists(cand)) {
                filePath = cand;
                break;
              }
            }
            details.templates.push({ name: tName, synonym: tName, filePath, isAdopted });
          }
        }

        // HTTPService: URLTemplate -> Method
        const urlTemplatesRaw = Array.isArray(childObjects.URLTemplate) ? childObjects.URLTemplate : [];
        if (urlTemplatesRaw.length > 0 || obj.category === 'HTTPServices') {
          details.urlTemplates = [];
          for (const ut of urlTemplatesRaw) {
            const uo = ut as Record<string, unknown>;
            const uProps = (uo.Properties ?? {}) as Record<string, unknown>;
            const uCo = (uo.ChildObjects ?? {}) as Record<string, unknown>;
            const methodsRaw = Array.isArray(uCo.Method) ? uCo.Method : [];
            const methods = methodsRaw.map((m) => {
              const mo = m as Record<string, unknown>;
              const mp = (mo.Properties ?? {}) as Record<string, unknown>;
              return {
                uuid: String(mo['@_uuid'] ?? ''),
                name: String(mp.Name ?? ''),
                synonym: extractRuText(mp.Synonym) || String(mp.Name ?? ''),
                comment: typeof mp.Comment === 'string' ? mp.Comment : '',
                httpMethod: String(mp.HTTPMethod ?? 'GET'),
                handler: String(mp.Handler ?? ''),
              };
            });
            details.urlTemplates.push({
              uuid: String(uo['@_uuid'] ?? ''),
              name: String(uProps.Name ?? ''),
              synonym: extractRuText(uProps.Synonym) || String(uProps.Name ?? ''),
              comment: typeof uProps.Comment === 'string' ? uProps.Comment : '',
              template: String(uProps.Template ?? ''),
              methods,
            });
          }
        }

        // WebService: Operation -> Parameter
        const opsRaw = Array.isArray(childObjects.Operation) ? childObjects.Operation : [];
        if (opsRaw.length > 0 || obj.category === 'WebServices') {
          details.wsOperations = [];
          for (const op of opsRaw) {
            const oo = op as Record<string, unknown>;
            const opProps = (oo.Properties ?? {}) as Record<string, unknown>;
            const opCo = (oo.ChildObjects ?? {}) as Record<string, unknown>;
            const paramsRaw = Array.isArray(opCo.Parameter) ? opCo.Parameter : [];
            const parameters = paramsRaw.map((p) => {
              const po = p as Record<string, unknown>;
              const pp = (po.Properties ?? {}) as Record<string, unknown>;
              return {
                uuid: String(po['@_uuid'] ?? ''),
                name: String(pp.Name ?? ''),
                synonym: extractRuText(pp.Synonym) || String(pp.Name ?? ''),
                comment: typeof pp.Comment === 'string' ? pp.Comment : '',
                valueType: String(pp.XDTOValueType ?? 'xs:string'),
                nillable: pp.Nillable === true || pp.Nillable === 'true',
                direction: String(pp.TransferDirection ?? 'In'),
              };
            });
            details.wsOperations.push({
              uuid: String(oo['@_uuid'] ?? ''),
              name: String(opProps.Name ?? ''),
              synonym: extractRuText(opProps.Synonym) || String(opProps.Name ?? ''),
              comment: typeof opProps.Comment === 'string' ? opProps.Comment : '',
              returnType: String(opProps.XDTOReturningValueType ?? 'xs:string'),
              nillable: opProps.Nillable === true || opProps.Nillable === 'true',
              transactioned: opProps.Transactioned === true || opProps.Transactioned === 'true',
              procedureName: String(opProps.ProcedureName ?? ''),
              parameters,
            });
          }
        }

        // IntegrationService: IntegrationServiceChannel
        const chRaw = Array.isArray(childObjects.IntegrationServiceChannel) ? childObjects.IntegrationServiceChannel : [];
        if (chRaw.length > 0 || obj.category === 'IntegrationServices') {
          details.integrationChannels = chRaw.map((c) => {
            const co = c as Record<string, unknown>;
            const cp = (co.Properties ?? {}) as Record<string, unknown>;
            return {
              uuid: String(co['@_uuid'] ?? ''),
              name: String(cp.Name ?? ''),
              synonym: extractRuText(cp.Synonym) || String(cp.Name ?? ''),
              comment: typeof cp.Comment === 'string' ? cp.Comment : '',
              externalChannelName: String(cp.ExternalIntegrationServiceChannelName ?? ''),
              direction: String(cp.MessageDirection ?? 'Receive'),
              receiveHandler: String(cp.ReceiveMessageProcessing ?? ''),
              transactioned: cp.Transactioned === true || cp.Transactioned === 'true',
            };
          });
        }

        // DocumentJournal: Column
        const colsRaw = Array.isArray(childObjects.Column) ? childObjects.Column : [];
        if (colsRaw.length > 0 || obj.category === 'DocumentJournals') {
          details.journalColumns = colsRaw.map((c) => {
            const co = c as Record<string, unknown>;
            const cp = (co.Properties ?? {}) as Record<string, unknown>;
            const refsNode = (cp.References ?? {}) as Record<string, unknown>;
            const refItems = Array.isArray(refsNode.Item) ? refsNode.Item : refsNode.Item ? [refsNode.Item] : [];
            const references = refItems
              .map((it) => (typeof it === 'string' ? it : String((it as Record<string, unknown>)?.['#text'] ?? '')))
              .filter(Boolean);
            return {
              uuid: String(co['@_uuid'] ?? ''),
              name: String(cp.Name ?? ''),
              synonym: extractRuText(cp.Synonym) || String(cp.Name ?? ''),
              comment: typeof cp.Comment === 'string' ? cp.Comment : '',
              references,
            };
          });
        }

        // ChartOfAccounts: AccountingFlag & ExtDimensionAccountingFlag
        const afRaw = Array.isArray(childObjects.AccountingFlag) ? childObjects.AccountingFlag : [];
        if (afRaw.length > 0 || obj.category === 'ChartsOfAccounts') {
          details.accountingFlags = afRaw.map((f) => {
            const fo = f as Record<string, unknown>;
            const fp = (fo.Properties ?? {}) as Record<string, unknown>;
            return {
              uuid: String(fo['@_uuid'] ?? ''),
              name: String(fp.Name ?? ''),
              synonym: extractRuText(fp.Synonym) || String(fp.Name ?? ''),
              comment: typeof fp.Comment === 'string' ? fp.Comment : '',
            };
          });
        }
        const eafRaw = Array.isArray(childObjects.ExtDimensionAccountingFlag) ? childObjects.ExtDimensionAccountingFlag : [];
        if (eafRaw.length > 0 || obj.category === 'ChartsOfAccounts') {
          details.extDimensionAccountingFlags = eafRaw.map((f) => {
            const fo = f as Record<string, unknown>;
            const fp = (fo.Properties ?? {}) as Record<string, unknown>;
            return {
              uuid: String(fo['@_uuid'] ?? ''),
              name: String(fp.Name ?? ''),
              synonym: extractRuText(fp.Synonym) || String(fp.Name ?? ''),
              comment: typeof fp.Comment === 'string' ? fp.Comment : '',
            };
          });
        }

        // Task: AddressingAttribute
        const addrRaw = Array.isArray(childObjects.AddressingAttribute) ? childObjects.AddressingAttribute : [];
        if (addrRaw.length > 0 || obj.category === 'Tasks') {
          details.addressingAttributes = [];
          for (const a of addrRaw) {
            const built = buildAttrProps(a, obj.xmlPath, obj.isLocked);
            if (built) details.addressingAttributes.push(built);
          }
        }

        // Subsystem: child Subsystems
        const subRaw = Array.isArray(childObjects.Subsystem) ? childObjects.Subsystem : [];
        if (subRaw.length > 0 || obj.category === 'Subsystems') {
          details.childSubsystems = subRaw
            .map((s) => (typeof s === 'string' ? s : String((s as Record<string, unknown>)?.['#text'] ?? '')))
            .filter(Boolean);
        }
      }
    }
  } catch {
    // Fallback to filesystem scanning below if XML parse fails
  }

  // Forms from filesystem (always reliable)
  const formsDir = path.join(obj.dirPath, 'Forms');
  if (await exists(formsDir)) {
    const entries = await fsp.readdir(formsDir, { withFileTypes: true });
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const formXmlPath = path.join(formsDir, e.name, 'Ext', 'Form.xml');
      const modulePath = path.join(formsDir, e.name, 'Ext', 'Form', 'Module.bsl');
      const formMetaXml = path.join(formsDir, `${e.name}.xml`);
      let synonym = e.name;
      let isAdopted = false;
      if (await exists(formMetaXml)) {
        try {
          const head = await readHead(formMetaXml, 4096);
          synonym = extractSynonymFromHead(head) || e.name;
        } catch {
          // ignore
        }
        isAdopted = await checkXmlAdopted(formMetaXml);
      }
      if (await exists(formXmlPath)) {
        details.forms.push({
          name: e.name,
          synonym,
          formXmlPath,
          modulePath,
          hasModule: await exists(modulePath),
          isAdopted,
        });
      }
    }
    details.forms.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  }

  // CommonForm special handling (the object itself IS a form!)
  if (obj.category === 'CommonForms') {
    const formXmlPath = path.join(obj.dirPath, 'Ext', 'Form.xml');
    const modulePath = path.join(obj.dirPath, 'Ext', 'Form', 'Module.bsl');
    if (await exists(formXmlPath)) {
      details.forms.push({
        name: obj.name,
        synonym: obj.synonym,
        formXmlPath,
        modulePath,
        hasModule: await exists(modulePath),
        isAdopted: obj.isAdopted,
      });
    }
  }

  // Templates fallback from filesystem
  if (details.templates.length === 0) {
    const tplDir = path.join(obj.dirPath, 'Templates');
    if (await exists(tplDir)) {
      const entries = await fsp.readdir(tplDir, { withFileTypes: true });
      for (const e of entries) {
        if (e.isDirectory()) {
          details.templates.push({ name: e.name, synonym: e.name });
        }
      }
    }
  }

  // Object modules
  const moduleCandidates: { file: string; label: string; kind: string }[] = [
    { file: 'Module.bsl', label: 'Модуль', kind: 'Module' },
    { file: 'ObjectModule.bsl', label: 'Модуль объекта', kind: 'ObjectModule' },
    { file: 'ManagerModule.bsl', label: 'Модуль менеджера', kind: 'ManagerModule' },
    { file: 'RecordSetModule.bsl', label: 'Модуль набора записей', kind: 'RecordSetModule' },
    { file: 'CommandModule.bsl', label: 'Модуль команды', kind: 'CommandModule' },
    { file: 'ValueManagerModule.bsl', label: 'Модуль менеджера значения', kind: 'ValueManagerModule' },
  ];

  for (const cand of moduleCandidates) {
    const full = path.join(obj.dirPath, 'Ext', cand.file);
    if (await exists(full)) {
      details.modules.push({
        label: cand.label,
        kind: cand.kind,
        filePath: full,
      });
    }
  }

  // Roles: Rights.xml
  if (obj.category === 'Roles') {
    const rightsPath = path.join(obj.dirPath, 'Ext', 'Rights.xml');
    if (await exists(rightsPath)) {
      details.modules.push({
        label: 'Права (Rights.xml)',
        kind: 'RightsXml',
        filePath: rightsPath,
      });
    }
  }

  return details;
}

export async function readTextFile(filePath: string): Promise<{ content: string; hasBom: boolean }> {
  const buf = await fsp.readFile(filePath);
  const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  const content = hasBom ? buf.subarray(3).toString('utf8') : buf.toString('utf8');
  return { content, hasBom };
}

export async function writeTextFile(filePath: string, content: string, addBom = true): Promise<void> {
  await fsp.mkdir(path.dirname(filePath), { recursive: true });
  const text = addBom ? '\uFEFF' + content.replace(/^\uFEFF/, '') : content;
  await fsp.writeFile(filePath, text, 'utf8');
}

export async function searchCodeInFolder(
  rootPath: string,
  query: string,
  maxResults = 150
): Promise<CodeSearchMatch[]> {
  const matches: CodeSearchMatch[] = [];
  const q = query.trim().toLowerCase();
  if (!q) return matches;

  const queue: string[] = [rootPath];
  const skipDirs = new Set(['.git', 'node_modules', 'build', '.build', 'dist']);
  const excluded = getEffectiveExcludedPatterns(rootPath);

  while (queue.length > 0 && matches.length < maxResults) {
    const dir = queue.shift()!;
    let entries: fs.Dirent[];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    const bslFiles: string[] = [];
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) {
          const nextDir = path.join(dir, entry.name);
          if (!isPathExcluded(rootPath, nextDir, excluded)) {
            queue.push(nextDir);
          }
        }
      } else if (entry.isFile() && entry.name.endsWith('.bsl')) {
        bslFiles.push(path.join(dir, entry.name));
      }
    }

    for (const file of bslFiles) {
      if (matches.length >= maxResults) break;
      try {
        const text = await fsp.readFile(file, 'utf8');
        if (!text.toLowerCase().includes(q)) continue;
        const lines = text.split(/\r?\n/);
        for (let idx = 0; idx < lines.length; idx++) {
          const lineText = lines[idx];
          const col = lineText.toLowerCase().indexOf(q);
          if (col !== -1) {
            matches.push({
              filePath: file,
              relativePath: path.relative(rootPath, file),
              line: idx + 1,
              column: col + 1,
              preview: lineText.trim().slice(0, 140),
            });
            if (matches.length >= maxResults) break;
          }
        }
      } catch {
        // ignore unreadable files
      }
    }
  }

  return matches;
}

const symbolIndexCache = new Map<string, ProjectSymbolEntry[]>();
const symbolIndexInFlight = new Map<string, Promise<ProjectSymbolEntry[]>>();
const symbolCachePersistTimers = new Map<string, NodeJS.Timeout>();
let symbolCacheDir: string | null = null;

export function setSymbolCacheDir(dir: string): void {
  symbolCacheDir = dir;
}

function getSymbolCacheFilePath(rootKey: string): string | null {
  if (!symbolCacheDir) return null;
  const hash = crypto.createHash('sha1').update(rootKey).digest('hex').slice(0, 16);
  return path.join(symbolCacheDir, `symbols_${hash}.json`);
}

function schedulePersistSymbolCache(rootKey: string): void {
  const file = getSymbolCacheFilePath(rootKey);
  if (!file) return;
  const prev = symbolCachePersistTimers.get(rootKey);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(async () => {
    symbolCachePersistTimers.delete(rootKey);
    const items = symbolIndexCache.get(rootKey);
    if (!items || !symbolCacheDir) return;
    try {
      await fsp.mkdir(symbolCacheDir, { recursive: true });
      const excludedKey = (projectExcludedDirs.get(rootKey) ?? []).join('|');
      await fsp.writeFile(
        file,
        JSON.stringify({ version: 1, rootKey, excludedKey, updatedAt: Date.now(), items }),
        'utf8'
      );
    } catch {
      // ignore cache write error
    }
  }, 1500);
  symbolCachePersistTimers.set(rootKey, timer);
}

export function invalidateSymbolCache(rootPath?: string): void {
  if (!rootPath) {
    symbolIndexCache.clear();
    symbolIndexInFlight.clear();
  } else {
    const k = rootPath.toLowerCase();
    symbolIndexCache.delete(k);
    symbolIndexInFlight.delete(k);
  }
}

export async function updateSymbolCacheForFile(filePath: string): Promise<void> {
  if (!filePath.toLowerCase().endsWith('.bsl')) return;
  const normFile = filePath.toLowerCase();
  const methodRe =
    /^[ \t]*(?:Асинх\s+|Async\s+)?(Процедура|Procedure|Функция|Function)\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\(([^)\r\n]*)\)([^\r\n]*)/gim;

  for (const [rootKey, list] of symbolIndexCache.entries()) {
    const rootPrefix = rootKey.endsWith('\\') || rootKey.endsWith('/') ? rootKey : `${rootKey}\\`;
    if (!normFile.startsWith(rootPrefix) && !normFile.startsWith(rootKey.replace(/\\/g, '/') + '/')) {
      continue;
    }
    const filtered = list.filter((s) => s.filePath.toLowerCase() !== normFile);
    try {
      const text = await fsp.readFile(filePath, 'utf8');
      const rel = path.relative(rootKey, filePath);
      const ownerTitle = formatOwnerTitle(rel);
      methodRe.lastIndex = 0;
      let m: RegExpExecArray | null;
      let lastPos = 0;
      let lineNo = 1;
      while ((m = methodRe.exec(text)) !== null) {
        for (let p = lastPos; p < m.index; p++) {
          if (text.charCodeAt(p) === 10) lineNo++;
        }
        lastPos = m.index;
        const kind: 'procedure' | 'function' = /функц|function/i.test(m[1]) ? 'function' : 'procedure';
        const tail = m[4] || '';
        filtered.push({
          name: m[2],
          kind,
          isExport: /(?:Экспорт|Export)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(tail),
          params: m[3].trim(),
          line: lineNo,
          filePath,
          relativePath: rel,
          ownerTitle,
        });
      }
    } catch {
      // file deleted — already removed via filter
    }
    symbolIndexCache.set(rootKey, filtered);
    schedulePersistSymbolCache(rootKey);
  }
}

const CATEGORY_RU_SHORT: Record<string, string> = {
  CommonModules: 'ОбщийМодуль',
  Catalogs: 'Справочник',
  Documents: 'Документ',
  DataProcessors: 'Обработка',
  Reports: 'Отчет',
  InformationRegisters: 'РегистрСведений',
  AccumulationRegisters: 'РегистрНакопления',
  AccountingRegisters: 'РегистрБухгалтерии',
  CalculationRegisters: 'РегистрРасчета',
  ChartsOfCharacteristicTypes: 'ПланВидовХарактеристик',
  ChartsOfAccounts: 'ПланСчетов',
  ChartsOfCalculationTypes: 'ПланВидовРасчета',
  ExchangePlans: 'ПланОбмена',
  BusinessProcesses: 'БизнесПроцесс',
  Tasks: 'Задача',
  CommonForms: 'ОбщаяФорма',
  CommonCommands: 'ОбщаяКоманда',
  HTTPServices: 'HTTPСервис',
  WebServices: 'WebСервис',
};

function formatOwnerTitle(relPath: string): string {
  const parts = relPath.replace(/\\/g, '/').split('/');
  for (let i = 0; i < parts.length - 1; i++) {
    const ruCat = CATEGORY_RU_SHORT[parts[i]];
    if (ruCat && parts[i + 1]) {
      const objName = parts[i + 1];
      const formIdx = parts.indexOf('Forms', i + 2);
      if (formIdx !== -1 && parts[formIdx + 1]) {
        return `${ruCat}.${objName}.${parts[formIdx + 1]}`;
      }
      const fileName = parts[parts.length - 1];
      if (fileName === 'ManagerModule.bsl') return `${ruCat}.${objName} (Менеджер)`;
      if (fileName === 'ObjectModule.bsl') return `${ruCat}.${objName} (Объект)`;
      if (fileName === 'RecordSetModule.bsl') return `${ruCat}.${objName} (НаборЗаписей)`;
      if (fileName === 'CommandModule.bsl') return `${ruCat}.${objName} (Команда)`;
      return `${ruCat}.${objName}`;
    }
  }
  const fileName = parts[parts.length - 1];
  if (fileName === 'ManagedApplicationModule.bsl') return 'МодульУправляемогоПриложения';
  if (fileName === 'SessionModule.bsl') return 'МодульСеанса';
  if (fileName === 'ExternalConnectionModule.bsl') return 'МодульВнешнегоСоединения';
  return parts.slice(-3).join('/');
}

async function collectBslFilesFast(rootPath: string): Promise<string[]> {
  const skipDirs = new Set(['.git', 'node_modules', 'build', '.build', 'dist', 'release']);
  const bslFiles: string[] = [];
  let currentLevel: string[] = [rootPath];

  while (currentLevel.length > 0) {
    const nextLevel: string[] = [];
    for (let i = 0; i < currentLevel.length; i += 48) {
      const batch = currentLevel.slice(i, i + 48);
      const results = await Promise.all(
        batch.map(async (dir) => {
          try {
            return { dir, entries: await fsp.readdir(dir, { withFileTypes: true }) };
          } catch {
            return { dir, entries: [] as fs.Dirent[] };
          }
        })
      );
      const excluded = getEffectiveExcludedPatterns(rootPath);
      for (const { dir, entries } of results) {
        for (const entry of entries) {
          if (entry.isDirectory()) {
            if (!skipDirs.has(entry.name)) {
              const nextDir = path.join(dir, entry.name);
              if (!isPathExcluded(rootPath, nextDir, excluded)) {
                nextLevel.push(nextDir);
              }
            }
          } else if (entry.isFile() && entry.name.endsWith('.bsl')) {
            bslFiles.push(path.join(dir, entry.name));
          }
        }
      }
    }
    currentLevel = nextLevel;
  }
  return bslFiles;
}

async function buildSymbolIndex(rootPath: string): Promise<ProjectSymbolEntry[]> {
  const key = rootPath.toLowerCase();
  const cached = symbolIndexCache.get(key);
  if (cached) return cached;
  const inflight = symbolIndexInFlight.get(key);
  if (inflight) return inflight;

  const task = (async () => {
    // 1. Try instant load from persistent disk cache
    const cacheFile = getSymbolCacheFilePath(key);
    if (cacheFile) {
      try {
        const raw = await fsp.readFile(cacheFile, 'utf8');
        const parsed = JSON.parse(raw) as { version?: number; excludedKey?: string; items?: ProjectSymbolEntry[] };
        const currentExcludedKey = (projectExcludedDirs.get(key) ?? []).join('|');
        if (
          parsed?.version === 1 &&
          (parsed.excludedKey || '') === currentExcludedKey &&
          Array.isArray(parsed.items) &&
          parsed.items.length > 0
        ) {
          symbolIndexCache.set(key, parsed.items);
          symbolIndexInFlight.delete(key);
          return parsed.items;
        }
      } catch {
        // cache miss or unreadable -> build fresh
      }
    }

    const bslFiles = await collectBslFilesFast(rootPath);
    const symbols: ProjectSymbolEntry[] = [];
    const methodRe =
      /^[ \t]*(?:Асинх\s+|Async\s+)?(Процедура|Procedure|Функция|Function)\s+([А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*)\s*\(([^)\r\n]*)\)([^\r\n]*)/gim;

    const BATCH = 64;
    for (let i = 0; i < bslFiles.length; i += BATCH) {
      const batch = bslFiles.slice(i, i + BATCH);
      const batchResults = await Promise.all(
        batch.map(async (file) => {
          const out: ProjectSymbolEntry[] = [];
          try {
            const text = await fsp.readFile(file, 'utf8');
            if (!text) return out;
            const rel = path.relative(rootPath, file);
            const ownerTitle = formatOwnerTitle(rel);
            methodRe.lastIndex = 0;
            let m: RegExpExecArray | null;
            let lastPos = 0;
            let lineNo = 1;
            while ((m = methodRe.exec(text)) !== null) {
              for (let p = lastPos; p < m.index; p++) {
                if (text.charCodeAt(p) === 10) lineNo++;
              }
              lastPos = m.index;
              const kind: 'procedure' | 'function' = /функц|function/i.test(m[1]) ? 'function' : 'procedure';
              const name = m[2];
              const params = m[3].trim();
              const tail = m[4] || '';
              const isExport = /(?:Экспорт|Export)(?![А-Яа-яЁёA-Za-z0-9_])/i.test(tail);
              out.push({
                name,
                kind,
                isExport,
                params,
                line: lineNo,
                filePath: file,
                relativePath: rel,
                ownerTitle,
              });
            }
          } catch {
            // ignore unreadable files
          }
          return out;
        })
      );
      for (const arr of batchResults) {
        for (const s of arr) symbols.push(s);
      }
    }

    symbolIndexCache.set(key, symbols);
    symbolIndexInFlight.delete(key);
    schedulePersistSymbolCache(key);
    return symbols;
  })();

  symbolIndexInFlight.set(key, task);
  return task;
}

export async function searchProjectSymbols(
  rootPath: string,
  query: string,
  maxResults = 80
): Promise<{ totalIndexed: number; items: ProjectSymbolEntry[] }> {
  const all = await buildSymbolIndex(rootPath);
  const q = query.trim().toLowerCase();
  if (!q) {
    return {
      totalIndexed: all.length,
      items: all.slice(0, maxResults),
    };
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: { item: ProjectSymbolEntry; score: number }[] = [];

  for (const item of all) {
    const nameLow = item.name.toLowerCase();
    const ownerLow = item.ownerTitle.toLowerCase();
    const combined = `${ownerLow}.${nameLow}`;
    let matched = true;
    for (const tok of tokens) {
      if (!combined.includes(tok)) {
        matched = false;
        break;
      }
    }
    if (!matched) continue;

    let score = 0;
    if (nameLow === q) score += 100;
    else if (nameLow.startsWith(q)) score += 60;
    else if (nameLow.includes(q)) score += 35;
    else if (ownerLow.includes(q)) score += 15;
    if (item.isExport) score += 5;
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, 'ru'));
  return {
    totalIndexed: all.length,
    items: scored.slice(0, maxResults).map((s) => s.item),
  };
}

export async function saveMetadataAttributeProps(attr: MetadataAttributeProps): Promise<void> {
  const { XMLBuilder } = await import('fast-xml-parser');
  const orderedParser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: false,
    parseTagValue: false,
  });
  const orderedBuilder = new XMLBuilder({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    format: true,
    indentBy: '\t',
    suppressEmptyNode: true,
  });

  type Node = Record<string, unknown> & { ':@'?: Record<string, string>; '#text'?: string };
  const tagOf = (n: Node) => Object.keys(n).find((k) => k !== ':@' && k !== '#text' && k !== '?xml');
  const chOf = (n: Node, t?: string): Node[] => {
    const k = t ?? tagOf(n);
    return k && Array.isArray(n[k]) ? (n[k] as Node[]) : [];
  };
  const findCh = (arr: Node[], t: string) => arr.find((c) => tagOf(c) === t);

  const rawXml = await fsp.readFile(attr.objectXmlPath, 'utf8');
  const ast = parseOrderedXml(orderedParser, rawXml) as Node[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) throw new Error('Некорректный XML объекта метаданных');
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== 'InternalInfo';
  });
  if (!objNode) throw new Error('Не найден узел объекта метаданных');
  const childObjects = findCh(chOf(objNode), 'ChildObjects');
  if (!childObjects) throw new Error('Не найден ChildObjects');

  let container = chOf(childObjects, 'ChildObjects');
  if (attr.tabularSectionName) {
    const tsNode = container.find((c) => {
      if (tagOf(c) !== 'TabularSection') return false;
      const p = findCh(chOf(c, 'TabularSection'), 'Properties');
      const n = p ? findCh(chOf(p, 'Properties'), 'Name') : undefined;
      return n && chOf(n, 'Name')[0]?.['#text'] === attr.tabularSectionName;
    });
    const tsCo = tsNode ? findCh(chOf(tsNode, 'TabularSection'), 'ChildObjects') : undefined;
    if (!tsCo) throw new Error(`Не найдена табличная часть ${attr.tabularSectionName}`);
    container = chOf(tsCo, 'ChildObjects');
  }

  const targetAttr = container.find(
    (c) =>
      (tagOf(c) === 'Attribute' || tagOf(c) === 'Dimension' || tagOf(c) === 'Resource') &&
      c[':@']?.['@_uuid'] === attr.uuid
  );
  if (!targetAttr) throw new Error(`Не найден реквизит ${attr.name}`);
  const propsNode = findCh(chOf(targetAttr), 'Properties');
  if (!propsNode) throw new Error('Не найден узел Properties');
  const propsCh = chOf(propsNode, 'Properties');

  const setSimple = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    if (existing) {
      existing[tag] = val ? [{ '#text': val }] : [];
    } else if (val) {
      propsCh.push({ [tag]: [{ '#text': val }] });
    }
  };
  const setRu = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    const nodeVal: Node[] = val
      ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }]
      : [];
    if (existing) existing[tag] = nodeVal;
    else propsCh.push({ [tag]: nodeVal });
  };

  setSimple('Name', attr.name);
  setRu('Synonym', attr.synonym);
  setSimple('Comment', attr.comment);
  setRu('ToolTip', attr.toolTip);
  setSimple('Format', attr.format);
  setSimple('EditFormat', attr.editFormat);
  setSimple('MultiLine', String(attr.multiLine));
  setSimple('PasswordMode', String(attr.passwordMode));
  setSimple('FillChecking', attr.fillChecking || 'DontCheck');
  setSimple('Indexing', attr.indexing || 'DontIndex');

  const out = buildOrderedXml(orderedBuilder, ast);
  await fsp.writeFile(attr.objectXmlPath, out, 'utf8');
}

const PURPOSE_LABELS: Record<string, string> = {
  Customization: 'Адаптация',
  AddOn: 'Дополнение',
  Patch: 'Исправление',
};

export async function discoverLocalExtensions(
  rootPath: string,
  excludedDirs?: string[]
): Promise<ExtensionListEntry[]> {
  const excluded = getEffectiveExcludedPatterns(rootPath, excludedDirs);
  const results: ExtensionListEntry[] = [];
  const candidates: string[] = [];

  try {
    const topEntries = await fsp.readdir(rootPath, { withFileTypes: true });
    for (const e of topEntries) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'build') continue;
      const dir1 = path.join(rootPath, e.name);
      if (isPathExcluded(rootPath, dir1, excluded)) continue;
      if (await exists(path.join(dir1, 'Configuration.xml'))) {
        candidates.push(dir1);
      } else {
        // Also check 1 level deeper (e.g. cfe/ext1, cfe/ext_kontragenty)
        try {
          const sub = await fsp.readdir(dir1, { withFileTypes: true });
          for (const s of sub) {
            if (!s.isDirectory()) continue;
            const dir2 = path.join(dir1, s.name);
            if (isPathExcluded(rootPath, dir2, excluded)) continue;
            if (await exists(path.join(dir2, 'Configuration.xml'))) {
              candidates.push(dir2);
            }
          }
        } catch {
          // ignore
        }
      }
    }
  } catch {
    return results;
  }

  const srcCfe = path.join(rootPath, 'src', 'cfe');
  if (!isPathExcluded(rootPath, srcCfe, excluded)) {
    for (const dir of await exportFolders(srcCfe)) {
      if (isPathExcluded(rootPath, dir, excluded)) continue;
      if (await exists(path.join(dir, 'Configuration.xml'))) candidates.push(dir);
    }
  }

  for (const absDir of new Set(candidates)) {
    try {
      const head = await readHead(path.join(absDir, 'Configuration.xml'), 8192);
      const rawPurpose = extractTagValue(head, 'ConfigurationExtensionPurpose');
      const belonging = extractTagValue(head, 'ObjectBelonging');
      if (!rawPurpose && belonging !== 'Adopted') continue;

      const name = extractTagValue(head, 'Name') || path.basename(absDir);
      const synonym = extractSynonymFromHead(head) || name;
      const version = extractTagValue(head, 'Version');
      const namePrefix = extractTagValue(head, 'NamePrefix');
      const relPath = path.relative(rootPath, absDir);

      results.push({
        id: `local:${relPath}`,
        name,
        synonym,
        version,
        purpose: PURPOSE_LABELS[rawPurpose] || rawPurpose || 'Дополнение',
        namePrefix,
        xmlPath: absDir,
        relPath,
        inDatabase: false,
        active: true,
        safeMode: false,
        unsafeActionProtection: false,
        scope: 'Информационная база',
      });
    } catch {
      // ignore
    }
  }

  results.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return results;
}
