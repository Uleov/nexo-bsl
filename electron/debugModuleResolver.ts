import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { SourceSetInfo } from './types';

export const MODULE_PROPERTY_IDS = {
  COMMON_MODULE: 'd5963243-262e-4398-b4d7-fb16d06484f6',
  OBJECT_MODULE: 'a637f77f-3840-441d-a1c3-699c8c5cb7e0',
  MANAGER_MODULE: 'd1b64a2c-8078-4982-8190-8f81aefda192',
  RECORDSET_MODULE: '9f36fd70-4bf4-47f6-b235-935f73aab43f',
  ORDINARY_APPLICATION_MODULE: 'a78d9ce3-4e0c-48d5-9863-ae7342eedf94',
  MANAGED_APPLICATION_MODULE: 'd22e852a-cf8a-4f77-8ccb-3548e7792bea',
  EXTERNAL_CONNECTION_MODULE: 'a4a9c1e2-1e54-4c7f-af06-4ca341198fac',
  SESSION_MODULE: '9b7bbbae-9771-46f2-9e4d-2489e0ffc702',
  VALUE_MANAGER_MODULE: '3e58c91f-9aaa-4f42-8999-4baf33907b75',
  SETTINGS_STORAGE_MANAGER_MODULE: '0c8cad23-bf8c-468e-b49e-12f1927c048b',
  FORM_MODULE: '32e087ab-1491-49b6-aba7-43571b41ac2b',
  COMMAND_MODULE: '078a6af8-d22c-4248-9c33-7e90075a3d2c',
} as const;

const ZERO_VERSION = '0000000000000000000000000000000000000000';

export interface ResolvedModuleInfo {
  filePath: string;
  objectId: string;
  propertyId: string;
  moduleType: 'ConfigModule' | 'ExtensionModule' | 'ExtMDModule';
  extensionName: string;
  url?: string;
  extId?: string;
  version: string;
  displayName: string;
}

const FOLDER_TO_RU_CATEGORY: Record<string, string> = {
  CommonModules: 'ОбщийМодуль',
  Catalogs: 'Справочник',
  Documents: 'Документ',
  DocumentJournals: 'ЖурналДокументов',
  Enums: 'Перечисление',
  Reports: 'Отчет',
  DataProcessors: 'Обработка',
  ChartsOfCharacteristicTypes: 'ПланВидовХарактеристик',
  ChartsOfAccounts: 'ПланСчетов',
  ChartsOfCalculationTypes: 'ПланВидовРасчета',
  InformationRegisters: 'РегистрСведений',
  AccumulationRegisters: 'РегистрНакопления',
  AccountingRegisters: 'РегистрБухгалтерии',
  CalculationRegisters: 'РегистрРасчета',
  BusinessProcesses: 'БизнесПроцесс',
  Tasks: 'Задача',
  Constants: 'Константа',
  ExchangePlans: 'ПланОбмена',
  WebServices: 'WebСервис',
  HTTPServices: 'HTTPСервис',
  CommonForms: 'ОбщаяФорма',
  CommonCommands: 'ОбщаяКоманда',
  SettingsStorages: 'ХранилищеНастроек',
  IntegrationServices: 'СервисИнтеграции',
  Bots: 'Бот',
  ExternalDataSources: 'ВнешнийИсточникДанных',
};

const RU_CATEGORY_TO_FOLDER: Record<string, string> = {};
for (const [folder, ru] of Object.entries(FOLDER_TO_RU_CATEGORY)) {
  RU_CATEGORY_TO_FOLDER[ru.toLowerCase()] = folder;
}
// English aliases from presentation strings
for (const folder of Object.keys(FOLDER_TO_RU_CATEGORY)) {
  const singular = folder.endsWith('s') ? folder.slice(0, -1) : folder;
  RU_CATEGORY_TO_FOLDER[singular.toLowerCase()] = folder;
}
RU_CATEGORY_TO_FOLDER['вебсервис'] = 'WebServices';
RU_CATEGORY_TO_FOLDER['httpсервис'] = 'HTTPServices';
RU_CATEGORY_TO_FOLDER['webсервис'] = 'WebServices';
RU_CATEGORY_TO_FOLDER['общиймодуль'] = 'CommonModules';
RU_CATEGORY_TO_FOLDER['общаяформа'] = 'CommonForms';
RU_CATEGORY_TO_FOLDER['общаякоманда'] = 'CommonCommands';

function normPath(p: string): string {
  return path.resolve(p).replace(/\//g, '\\').toLowerCase();
}

async function readUuidFromXml(xmlPath: string): Promise<string | null> {
  try {
    const fh = await fsp.open(xmlPath, 'r');
    try {
      const buf = Buffer.alloc(4096);
      const { bytesRead } = await fh.read(buf, 0, 4096, 0);
      const head = buf.subarray(0, bytesRead).toString('utf8');
      // First element with uuid="..." inside <MetaDataObject>
      const m = head.match(/<[A-Za-z0-9_:]+\s+[^>]*uuid="([0-9a-fA-F-]{36})"/);
      return m ? m[1].toLowerCase() : null;
    } finally {
      await fh.close();
    }
  } catch {
    return null;
  }
}

interface DumpInfoEntry {
  id: string;
  configVersion: string;
}

export class DebugModuleResolver {
  private sourceSets: SourceSetInfo[] = [];
  private byFile = new Map<string, ResolvedModuleInfo>();
  private byKey = new Map<string, ResolvedModuleInfo>();
  private liveVersions = new Map<string, string>();
  private liveUrls = new Map<string, string>();
  private liveExtIds = new Map<string, string>();
  private dumpInfoCache = new Map<string, Map<string, DumpInfoEntry>>();

  setSourceSets(sourceSets: SourceSetInfo[]): void {
    this.sourceSets = sourceSets;
    this.byFile.clear();
    this.byKey.clear();
    this.dumpInfoCache.clear();
  }

  private makeKey(objectId: string, propertyId: string, extensionName: string): string {
    return `${objectId.toLowerCase()}|${propertyId.toLowerCase()}|${(extensionName || '').toLowerCase()}`;
  }

  recordLiveVersion(
    objectId: string,
    propertyId: string,
    extensionName: string,
    version: string,
    url?: string,
    extId?: string
  ): void {
    if (!objectId || !propertyId) return;
    const key = this.makeKey(objectId, propertyId, extensionName);
    const cached = this.byKey.get(key);
    if (version && !/^0+$/.test(version)) {
      this.liveVersions.set(key, version);
      if (cached) cached.version = version;
    }
    if (url && url.trim()) {
      this.liveUrls.set(key, url.trim());
      if (cached) cached.url = url.trim();
    }
    if (extId && extId.trim()) {
      this.liveExtIds.set(key, extId.trim());
      if (cached) cached.extId = extId.trim();
    }
  }

  private async getDumpInfo(ssAbsPath: string): Promise<Map<string, DumpInfoEntry>> {
    const k = normPath(ssAbsPath);
    const cached = this.dumpInfoCache.get(k);
    if (cached) return cached;
    const map = new Map<string, DumpInfoEntry>();
    const cdiPath = path.join(ssAbsPath, 'ConfigDumpInfo.xml');
    try {
      const content = await fsp.readFile(cdiPath, 'utf8');
      const re = /<Metadata\s+name="([^"]+)"\s+id="([0-9a-fA-F-]{36})(?:\.\d+)?"(?:\s+configVersion="([0-9a-fA-F]+)")?/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(content)) !== null) {
        map.set(m[1], { id: m[2].toLowerCase(), configVersion: m[3] || ZERO_VERSION });
      }
    } catch {
      // ConfigDumpInfo.xml is optional
    }
    this.dumpInfoCache.set(k, map);
    return map;
  }

  private findSourceSetForFile(filePath: string): SourceSetInfo | null {
    const norm = normPath(filePath);
    let best: SourceSetInfo | null = null;
    let bestScore = -1;
    for (const ss of this.sourceSets) {
      if (!ss.absPath) continue;
      const base = normPath(ss.absPath);
      if (norm === base || norm.startsWith(`${base}\\`)) {
        let score = base.length;
        // When multiple EXTERNAL processors share the same folder, prefer the one whose object folder matches
        if (ss.type === 'EXTERNAL' && ss.configName) {
          const rel = path.relative(ss.absPath, filePath).replace(/\\/g, '/');
          const firstSeg = rel.split('/')[0] || '';
          if (firstSeg.toLowerCase() === ss.configName.toLowerCase()) {
            score += 10000;
          }
        }
        if (score > bestScore) {
          best = ss;
          bestScore = score;
        }
      }
    }
    return best;
  }

  private to1CFileUrl(filePath: string): string {
    return 'file://' + path.resolve(filePath).replace(/\\/g, '/');
  }

  private findExternalBinaryUrl(
    baseDir: string,
    objName: string,
    kindHint?: 'epf' | 'erf',
    explicitBinaryPath?: string
  ): string | undefined {
    if (explicitBinaryPath && fs.existsSync(explicitBinaryPath)) {
      return this.to1CFileUrl(explicitBinaryPath);
    }
    const ext = kindHint === 'erf' ? 'erf' : 'epf';
    const candidates = [
      path.join(baseDir, `${objName}.${ext}`),
      path.join(path.dirname(baseDir), `${objName}.${ext}`),
      path.join(path.dirname(path.dirname(baseDir)), `${objName}.${ext}`),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return this.to1CFileUrl(c);
    }
    return undefined;
  }

  private async resolveExternalModuleFromDir(
    baseDir: string,
    filePath: string,
    kindHint?: 'epf' | 'erf',
    explicitRootXml?: string,
    explicitBinaryPath?: string
  ): Promise<ResolvedModuleInfo | null> {
    const rel = path.relative(baseDir, filePath).replace(/\\/g, '/');
    const parts = rel.split('/');
    let objectId: string | null = null;
    let propertyId: string | null = null;
    let displayName = path.basename(filePath, '.bsl');
    const kindLabel = kindHint === 'erf' ? 'ERF' : 'EPF';
    const objName = parts[0] || '';

    // <ObjName>/Ext/ObjectModule.bsl
    if (parts.length === 3 && parts[1].toLowerCase() === 'ext' && parts[2].toLowerCase() === 'objectmodule.bsl') {
      const rootXml =
        explicitRootXml && fs.existsSync(explicitRootXml)
          ? explicitRootXml
          : path.join(baseDir, `${objName}.xml`);
      objectId = await readUuidFromXml(rootXml);
      propertyId = MODULE_PROPERTY_IDS.OBJECT_MODULE;
      displayName = `[${kindLabel}] ${objName} · Модуль объекта`;
    }
    // <ObjName>/Forms/<FormName>/Ext/Form/Module.bsl
    else if (
      parts.length === 6 &&
      parts[1] === 'Forms' &&
      parts[3].toLowerCase() === 'ext' &&
      parts[4].toLowerCase() === 'form' &&
      parts[5].toLowerCase() === 'module.bsl'
    ) {
      const [, , formName] = parts;
      objectId = await readUuidFromXml(path.join(baseDir, objName, 'Forms', `${formName}.xml`));
      propertyId = MODULE_PROPERTY_IDS.FORM_MODULE;
      displayName = `[${kindLabel}] ${objName} · Форма ${formName}`;
    }
    // <ObjName>/Commands/<CmdName>/Ext/CommandModule.bsl
    else if (
      parts.length === 5 &&
      parts[1] === 'Commands' &&
      parts[3].toLowerCase() === 'ext' &&
      parts[4].toLowerCase() === 'commandmodule.bsl'
    ) {
      const [, , cmdName] = parts;
      objectId = await readUuidFromXml(path.join(baseDir, objName, 'Commands', `${cmdName}.xml`));
      propertyId = MODULE_PROPERTY_IDS.COMMAND_MODULE;
      displayName = `[${kindLabel}] ${objName} · Команда ${cmdName}`;
    }

    if (!objectId || !propertyId) return null;

    const key = this.makeKey(objectId, propertyId, '');
    const liveVer = this.liveVersions.get(key);
    const liveUrl = this.liveUrls.get(key);
    const liveExtId = this.liveExtIds.get(key);
    const resolvedUrl = liveUrl || this.findExternalBinaryUrl(baseDir, objName, kindHint, explicitBinaryPath);
    const resolvedExtId = liveExtId || (propertyId === MODULE_PROPERTY_IDS.FORM_MODULE ? '1' : undefined);
    const resolved: ResolvedModuleInfo = {
      filePath: path.resolve(filePath),
      objectId: objectId.toLowerCase(),
      propertyId: propertyId.toLowerCase(),
      moduleType: 'ExtMDModule',
      extensionName: '',
      url: resolvedUrl,
      extId: resolvedExtId,
      version: liveVer || ZERO_VERSION,
      displayName,
    };
    this.byFile.set(normPath(filePath), resolved);
    this.byKey.set(key, resolved);
    return resolved;
  }

  private async tryResolveStandaloneExternalFile(filePath: string): Promise<ResolvedModuleInfo | null> {
    let cur = path.dirname(path.resolve(filePath));
    for (let depth = 0; depth < 6; depth++) {
      const parent = path.dirname(cur);
      if (!parent || parent === cur) break;
      const dirName = path.basename(cur);
      const siblingXml = path.join(parent, `${dirName}.xml`);
      if (fs.existsSync(siblingXml)) {
        try {
          const fh = await fsp.open(siblingXml, 'r');
          try {
            const buf = Buffer.alloc(2048);
            const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
            const head = buf.subarray(0, bytesRead).toString('utf8');
            const isEpf = /<ExternalDataProcessor\b/i.test(head);
            const isErf = /<ExternalReport\b/i.test(head);
            if (isEpf || isErf) {
              return this.resolveExternalModuleFromDir(parent, filePath, isErf ? 'erf' : 'epf', siblingXml);
            }
          } finally {
            await fh.close();
          }
        } catch {
          // ignore
        }
      }
      cur = parent;
    }
    return null;
  }

  async resolveFromFile(filePath: string): Promise<ResolvedModuleInfo | null> {
    const norm = normPath(filePath);
    const existing = this.byFile.get(norm);
    if (existing) {
      const key = this.makeKey(existing.objectId, existing.propertyId, existing.extensionName);
      const liveVer = this.liveVersions.get(key);
      if (liveVer) existing.version = liveVer;
      const liveUrl = this.liveUrls.get(key);
      if (liveUrl) existing.url = liveUrl;
      const liveExtId = this.liveExtIds.get(key);
      if (liveExtId) existing.extId = liveExtId;
      return existing;
    }

    const ss = this.findSourceSetForFile(filePath);
    if (!ss) {
      return this.tryResolveStandaloneExternalFile(filePath);
    }

    if (ss.type === 'EXTERNAL') {
      return this.resolveExternalModuleFromDir(
        ss.absPath,
        filePath,
        ss.externalKind,
        ss.externalXmlPath,
        ss.externalBinaryPath
      );
    }

    const rel = path.relative(ss.absPath, filePath).replace(/\\/g, '/');
    const parts = rel.split('/');
    const isExt = ss.type === 'EXTENSION';
    const extensionName = isExt ? ss.configName || ss.name : '';
    const moduleType: 'ConfigModule' | 'ExtensionModule' = isExt ? 'ExtensionModule' : 'ConfigModule';
    const dumpInfo = await this.getDumpInfo(ss.absPath);

    let objectId: string | null = null;
    let propertyId: string | null = null;
    let version = ZERO_VERSION;
    let displayName = path.basename(filePath, '.bsl');

    // Case 1: Root configuration modules: Ext/<Module>.bsl
    if (parts.length === 2 && parts[0].toLowerCase() === 'ext') {
      const fn = parts[1].toLowerCase();
      if (fn === 'managedapplicationmodule.bsl') {
        propertyId = MODULE_PROPERTY_IDS.MANAGED_APPLICATION_MODULE;
        displayName = 'Модуль управляемого приложения';
      } else if (fn === 'ordinaryapplicationmodule.bsl') {
        propertyId = MODULE_PROPERTY_IDS.ORDINARY_APPLICATION_MODULE;
        displayName = 'Модуль обычного приложения';
      } else if (fn === 'sessionmodule.bsl') {
        propertyId = MODULE_PROPERTY_IDS.SESSION_MODULE;
        displayName = 'Модуль сеанса';
      } else if (fn === 'externalconnectionmodule.bsl') {
        propertyId = MODULE_PROPERTY_IDS.EXTERNAL_CONNECTION_MODULE;
        displayName = 'Модуль внешнего соединения';
      }
      if (propertyId) {
        const cfgXml = path.join(ss.absPath, 'Configuration.xml');
        objectId = await readUuidFromXml(cfgXml);
        const cfgDumpKey = `Configuration.${ss.configName || 'Конфигурация'}`;
        const di = dumpInfo.get(cfgDumpKey);
        if (!objectId && di) objectId = di.id;
        if (di) version = di.configVersion;
      }
    }
    // Case 2: CommonForms/<FormName>/Ext/Form/Module.bsl
    else if (
      parts.length === 5 &&
      parts[0] === 'CommonForms' &&
      parts[2].toLowerCase() === 'ext' &&
      parts[3].toLowerCase() === 'form' &&
      parts[4].toLowerCase() === 'module.bsl'
    ) {
      const formName = parts[1];
      propertyId = MODULE_PROPERTY_IDS.FORM_MODULE;
      objectId = await readUuidFromXml(path.join(ss.absPath, 'CommonForms', `${formName}.xml`));
      const di = dumpInfo.get(`CommonForm.${formName}`);
      if (!objectId && di) objectId = di.id;
      if (di) version = di.configVersion;
      displayName = `Общая форма ${formName}`;
    }
    // Case 3: CommonCommands/<CmdName>/Ext/CommandModule.bsl
    else if (
      parts.length === 4 &&
      parts[0] === 'CommonCommands' &&
      parts[2].toLowerCase() === 'ext' &&
      parts[3].toLowerCase() === 'commandmodule.bsl'
    ) {
      const cmdName = parts[1];
      propertyId = MODULE_PROPERTY_IDS.COMMAND_MODULE;
      objectId = await readUuidFromXml(path.join(ss.absPath, 'CommonCommands', `${cmdName}.xml`));
      const di = dumpInfo.get(`CommonCommand.${cmdName}`);
      if (!objectId && di) objectId = di.id;
      if (di) version = di.configVersion;
      displayName = `Общая команда ${cmdName}`;
    }
    // Case 4: <Category>/<ObjectName>/Forms/<FormName>/Ext/Form/Module.bsl
    else if (
      parts.length === 7 &&
      parts[2] === 'Forms' &&
      parts[4].toLowerCase() === 'ext' &&
      parts[5].toLowerCase() === 'form' &&
      parts[6].toLowerCase() === 'module.bsl'
    ) {
      const [cat, objName, , formName] = parts;
      propertyId = MODULE_PROPERTY_IDS.FORM_MODULE;
      objectId = await readUuidFromXml(path.join(ss.absPath, cat, objName, 'Forms', `${formName}.xml`));
      const singularCat = cat.endsWith('s') ? cat.slice(0, -1) : cat;
      const di = dumpInfo.get(`${singularCat}.${objName}.Form.${formName}`);
      if (!objectId && di) objectId = di.id;
      if (di) version = di.configVersion;
      displayName = `${objName} · Форма ${formName}`;
    }
    // Case 5: <Category>/<ObjectName>/Commands/<CmdName>/Ext/CommandModule.bsl
    else if (
      parts.length === 6 &&
      parts[2] === 'Commands' &&
      parts[4].toLowerCase() === 'ext' &&
      parts[5].toLowerCase() === 'commandmodule.bsl'
    ) {
      const [cat, objName, , cmdName] = parts;
      propertyId = MODULE_PROPERTY_IDS.COMMAND_MODULE;
      objectId = await readUuidFromXml(path.join(ss.absPath, cat, objName, 'Commands', `${cmdName}.xml`));
      const singularCat = cat.endsWith('s') ? cat.slice(0, -1) : cat;
      const di = dumpInfo.get(`${singularCat}.${objName}.Command.${cmdName}`);
      if (!objectId && di) objectId = di.id;
      if (di) version = di.configVersion;
      displayName = `${objName} · Команда ${cmdName}`;
    }
    // Case 6: <Category>/<ObjectName>/Ext/<Module>.bsl
    else if (parts.length === 4 && parts[2].toLowerCase() === 'ext') {
      const [cat, objName, , fileName] = parts;
      const fn = fileName.toLowerCase();
      const modSuffix =
        fn === 'objectmodule.bsl'
          ? 'Модуль объекта'
          : fn === 'managermodule.bsl'
            ? 'Модуль менеджера'
            : fn === 'recordsetmodule.bsl'
              ? 'Модуль набора записей'
              : fn === 'valuemanagermodule.bsl'
                ? 'Модуль менеджера значения'
                : 'Модуль';

      if (fn === 'module.bsl') {
        propertyId = MODULE_PROPERTY_IDS.COMMON_MODULE;
      } else if (fn === 'objectmodule.bsl') {
        propertyId = MODULE_PROPERTY_IDS.OBJECT_MODULE;
      } else if (fn === 'managermodule.bsl') {
        propertyId =
          cat === 'SettingsStorages'
            ? MODULE_PROPERTY_IDS.SETTINGS_STORAGE_MANAGER_MODULE
            : MODULE_PROPERTY_IDS.MANAGER_MODULE;
      } else if (fn === 'recordsetmodule.bsl') {
        propertyId = MODULE_PROPERTY_IDS.RECORDSET_MODULE;
      } else if (fn === 'valuemanagermodule.bsl') {
        propertyId = MODULE_PROPERTY_IDS.VALUE_MANAGER_MODULE;
      }

      if (propertyId) {
        objectId = await readUuidFromXml(path.join(ss.absPath, cat, `${objName}.xml`));
        const singularCat = cat.endsWith('s') ? cat.slice(0, -1) : cat;
        const di = dumpInfo.get(`${singularCat}.${objName}`);
        if (!objectId && di) objectId = di.id;
        if (di) version = di.configVersion;
        displayName = fn === 'module.bsl' ? objName : `${objName} · ${modSuffix}`;
      }
    }

    if (!objectId || !propertyId) return null;

    const key = this.makeKey(objectId, propertyId, extensionName);
    const liveVer = this.liveVersions.get(key);
    const resolved: ResolvedModuleInfo = {
      filePath: path.resolve(filePath),
      objectId: objectId.toLowerCase(),
      propertyId: propertyId.toLowerCase(),
      moduleType,
      extensionName,
      version: liveVer || version || ZERO_VERSION,
      displayName: extensionName ? `[${extensionName}] ${displayName}` : displayName,
    };

    this.byFile.set(norm, resolved);
    this.byKey.set(key, resolved);
    return resolved;
  }

  /**
   * Reverse-resolve a live 1C stack frame (objectId, propertyId, extensionName, presentation)
   * back to a local .bsl file in the workspace.
   */
  async resolveFromStackFrame(
    objectId: string,
    propertyId: string,
    extensionName: string,
    presentation: string,
    moduleType?: string
  ): Promise<string | undefined> {
    if (objectId && propertyId) {
      const key = this.makeKey(objectId, propertyId, extensionName);
      const cached = this.byKey.get(key);
      if (cached && fs.existsSync(cached.filePath)) return cached.filePath;
    }

    const cleanPres = (presentation || '').split('(')[0].trim();
    const isExtMd =
      moduleType === 'ExtMDModule' ||
      /^(?:ВнешняяОбработка|ВнешнийОтчет|ExternalDataProcessor|ExternalReport)\./i.test(cleanPres);

    // 1. Handle ExternalDataProcessor / ExternalReport (.epf / .erf)
    if (isExtMd) {
      const externalSets = this.sourceSets.filter((s) => s.type === 'EXTERNAL' && s.absPath);
      const segs = cleanPres ? cleanPres.split('.') : [];
      const presObjName = segs.length >= 2 ? segs[1] : '';

      // 1a. Match by presentation segments inside EXTERNAL sourceSets
      if (segs.length >= 2) {
        for (const ss of externalSets) {
          const objName = ss.configName || presObjName;
          if (presObjName && objName.toLowerCase() !== presObjName.toLowerCase()) continue;
          let candidate: string | undefined;
          if (segs.length >= 4 && (segs[2].toLowerCase() === 'форма' || segs[2].toLowerCase() === 'form')) {
            candidate = path.join(ss.absPath, objName, 'Forms', segs[3], 'Ext', 'Form', 'Module.bsl');
          } else if (segs.length >= 4 && (segs[2].toLowerCase() === 'команда' || segs[2].toLowerCase() === 'command')) {
            candidate = path.join(ss.absPath, objName, 'Commands', segs[3], 'Ext', 'CommandModule.bsl');
          } else {
            candidate = path.join(ss.absPath, objName, 'Ext', 'ObjectModule.bsl');
          }
          if (candidate && fs.existsSync(candidate)) {
            if (objectId && propertyId) {
              const key = this.makeKey(objectId, propertyId, '');
              const info: ResolvedModuleInfo = {
                filePath: path.resolve(candidate),
                objectId: objectId.toLowerCase(),
                propertyId: propertyId.toLowerCase(),
                moduleType: 'ExtMDModule',
                extensionName: '',
                url: this.liveUrls.get(key),
                version: this.liveVersions.get(key) || ZERO_VERSION,
                displayName: segs.slice(0, -1).join('.'),
              };
              this.byKey.set(key, info);
              this.byFile.set(normPath(candidate), info);
            }
            return candidate;
          }
        }
      }

      // 1b. UUID scan fallback across all EXTERNAL sourceSets (works even if renamed at runtime / loaded via БСП)
      if (objectId) {
        const targetId = objectId.toLowerCase();
        const pid = (propertyId || '').toLowerCase();
        for (const ss of externalSets) {
          const objName = ss.configName || (ss.externalXmlPath ? path.basename(ss.externalXmlPath, '.xml') : '');
          if (!objName) continue;
          if (pid === MODULE_PROPERTY_IDS.OBJECT_MODULE || !pid) {
            const rootXml = ss.externalXmlPath || path.join(ss.absPath, `${objName}.xml`);
            const id = await readUuidFromXml(rootXml);
            if (id === targetId) {
              const bsl = path.join(ss.absPath, objName, 'Ext', 'ObjectModule.bsl');
              if (fs.existsSync(bsl)) {
                await this.resolveExternalModuleFromDir(ss.absPath, bsl, ss.externalKind, rootXml);
                return bsl;
              }
            }
          }
          if (pid === MODULE_PROPERTY_IDS.FORM_MODULE || !pid) {
            const formsDir = path.join(ss.absPath, objName, 'Forms');
            try {
              const entries = await fsp.readdir(formsDir, { withFileTypes: true });
              for (const ent of entries) {
                if (!ent.isFile() || !ent.name.endsWith('.xml')) continue;
                const id = await readUuidFromXml(path.join(formsDir, ent.name));
                if (id === targetId) {
                  const formName = ent.name.slice(0, -4);
                  const bsl = path.join(formsDir, formName, 'Ext', 'Form', 'Module.bsl');
                  if (fs.existsSync(bsl)) {
                    await this.resolveExternalModuleFromDir(ss.absPath, bsl, ss.externalKind, ss.externalXmlPath);
                    return bsl;
                  }
                }
              }
            } catch {
              // no Forms dir
            }
          }
          if (pid === MODULE_PROPERTY_IDS.COMMAND_MODULE || !pid) {
            const cmdsDir = path.join(ss.absPath, objName, 'Commands');
            try {
              const entries = await fsp.readdir(cmdsDir, { withFileTypes: true });
              for (const ent of entries) {
                if (!ent.isFile() || !ent.name.endsWith('.xml')) continue;
                const id = await readUuidFromXml(path.join(cmdsDir, ent.name));
                if (id === targetId) {
                  const cmdName = ent.name.slice(0, -4);
                  const bsl = path.join(cmdsDir, cmdName, 'Ext', 'CommandModule.bsl');
                  if (fs.existsSync(bsl)) {
                    await this.resolveExternalModuleFromDir(ss.absPath, bsl, ss.externalKind, ss.externalXmlPath);
                    return bsl;
                  }
                }
              }
            } catch {
              // no Commands dir
            }
          }
        }
      }
    }

    // Parse presentation string, e.g.:
    // "ОбщийМодуль.ТестОтладки.Модуль.ВыполнитьРасчет(...)"
    // "МоеРасширение Документ.ЗаказКлиента.МодульОбъекта.ПриЗаписи(...)"
    // "Обработка.Тест.Форма.Форма.ПриСозданииНаСервере(...)"
    // "МодульУправляемогоПриложения.ПриНачалеРаботыСистемы(...)"
    if (cleanPres) {
      const candidateSets = extensionName
        ? this.sourceSets.filter(
            (s) =>
              s.type === 'EXTENSION' &&
              (s.configName.toLowerCase() === extensionName.toLowerCase() ||
                s.name.toLowerCase() === extensionName.toLowerCase())
          )
        : this.sourceSets.filter((s) => s.type === 'CONFIGURATION');
      const setsToCheck = candidateSets.length > 0 ? candidateSets : this.sourceSets;

      // Strip leading extension name prefix if present
      let pathPart = cleanPres;
      if (extensionName && pathPart.toLowerCase().startsWith(extensionName.toLowerCase() + ' ')) {
        pathPart = pathPart.slice(extensionName.length + 1).trim();
      }
      // Also handle "<Extension> <Type>.<Name>..." even if extensionName was empty
      if (pathPart.includes(' ')) {
        const spaceParts = pathPart.split(/\s+/);
        if (spaceParts.length >= 2 && spaceParts[1].includes('.')) {
          pathPart = spaceParts[1];
        }
      }

      const segs = pathPart.split('.');
      for (const ss of setsToCheck) {
        const found = this.matchSegmentsInSourceSet(ss.absPath, segs, propertyId);
        if (found) {
          // Cache for fast future lookup
          if (objectId && propertyId) {
            const key = this.makeKey(objectId, propertyId, extensionName);
            const info: ResolvedModuleInfo = {
              filePath: found,
              objectId: objectId.toLowerCase(),
              propertyId: propertyId.toLowerCase(),
              moduleType: extensionName ? 'ExtensionModule' : 'ConfigModule',
              extensionName,
              version: this.liveVersions.get(key) || ZERO_VERSION,
              displayName: segs.slice(0, -1).join('.'),
            };
            this.byKey.set(key, info);
            this.byFile.set(normPath(found), info);
          }
          return found;
        }
      }
    }

    // Fallback: search ConfigDumpInfo.xml by objectId
    if (objectId) {
      const targetId = objectId.toLowerCase();
      for (const ss of this.sourceSets) {
        const di = await this.getDumpInfo(ss.absPath);
        for (const [metaName, entry] of di.entries()) {
          if (entry.id === targetId) {
            const fp = this.metaNameToBslPath(ss.absPath, metaName, propertyId);
            if (fp && fs.existsSync(fp)) return fp;
          }
        }
      }
    }

    return undefined;
  }

  private matchSegmentsInSourceSet(basePath: string, segs: string[], propertyId: string): string | undefined {
    if (!segs.length) return undefined;
    const firstLow = segs[0].toLowerCase();

    // Root app modules
    if (
      firstLow === 'модульуправляемогоприложения' ||
      firstLow === 'managedapplicationmodule' ||
      propertyId.toLowerCase() === MODULE_PROPERTY_IDS.MANAGED_APPLICATION_MODULE
    ) {
      const p = path.join(basePath, 'Ext', 'ManagedApplicationModule.bsl');
      if (fs.existsSync(p)) return p;
    }
    if (
      firstLow === 'модульобычногоприложения' ||
      firstLow === 'ordinaryapplicationmodule' ||
      propertyId.toLowerCase() === MODULE_PROPERTY_IDS.ORDINARY_APPLICATION_MODULE
    ) {
      const p = path.join(basePath, 'Ext', 'OrdinaryApplicationModule.bsl');
      if (fs.existsSync(p)) return p;
    }
    if (
      firstLow === 'модульсеанса' ||
      firstLow === 'sessionmodule' ||
      propertyId.toLowerCase() === MODULE_PROPERTY_IDS.SESSION_MODULE
    ) {
      const p = path.join(basePath, 'Ext', 'SessionModule.bsl');
      if (fs.existsSync(p)) return p;
    }
    if (
      firstLow === 'модульвнешнегосоединения' ||
      firstLow === 'externalconnectionmodule' ||
      propertyId.toLowerCase() === MODULE_PROPERTY_IDS.EXTERNAL_CONNECTION_MODULE
    ) {
      const p = path.join(basePath, 'Ext', 'ExternalConnectionModule.bsl');
      if (fs.existsSync(p)) return p;
    }

    const folder = RU_CATEGORY_TO_FOLDER[firstLow];
    if (!folder || segs.length < 2) return undefined;
    const objName = segs[1];

    if (folder === 'CommonForms') {
      const p = path.join(basePath, 'CommonForms', objName, 'Ext', 'Form', 'Module.bsl');
      return fs.existsSync(p) ? p : undefined;
    }
    if (folder === 'CommonCommands') {
      const p = path.join(basePath, 'CommonCommands', objName, 'Ext', 'CommandModule.bsl');
      return fs.existsSync(p) ? p : undefined;
    }

    if (segs.length >= 4 && (segs[2].toLowerCase() === 'форма' || segs[2].toLowerCase() === 'form')) {
      const p = path.join(basePath, folder, objName, 'Forms', segs[3], 'Ext', 'Form', 'Module.bsl');
      return fs.existsSync(p) ? p : undefined;
    }
    if (segs.length >= 4 && (segs[2].toLowerCase() === 'команда' || segs[2].toLowerCase() === 'command')) {
      const p = path.join(basePath, folder, objName, 'Commands', segs[3], 'Ext', 'CommandModule.bsl');
      return fs.existsSync(p) ? p : undefined;
    }

    const bslFile = this.propertyIdToBslFileName(propertyId, segs[2]);
    if (bslFile) {
      const p = path.join(basePath, folder, objName, 'Ext', bslFile);
      if (fs.existsSync(p)) return p;
    }
    return undefined;
  }

  private propertyIdToBslFileName(propertyId: string, segHint?: string): string | null {
    const pid = (propertyId || '').toLowerCase();
    if (pid === MODULE_PROPERTY_IDS.COMMON_MODULE) return 'Module.bsl';
    if (pid === MODULE_PROPERTY_IDS.OBJECT_MODULE) return 'ObjectModule.bsl';
    if (pid === MODULE_PROPERTY_IDS.MANAGER_MODULE || pid === MODULE_PROPERTY_IDS.SETTINGS_STORAGE_MANAGER_MODULE) {
      return 'ManagerModule.bsl';
    }
    if (pid === MODULE_PROPERTY_IDS.RECORDSET_MODULE) return 'RecordSetModule.bsl';
    if (pid === MODULE_PROPERTY_IDS.VALUE_MANAGER_MODULE) return 'ValueManagerModule.bsl';
    const hint = (segHint || '').toLowerCase();
    if (hint.includes('объекта') || hint === 'objectmodule') return 'ObjectModule.bsl';
    if (hint.includes('менеджеразначения') || hint === 'valuemanagermodule') return 'ValueManagerModule.bsl';
    if (hint.includes('менеджера') || hint === 'managermodule') return 'ManagerModule.bsl';
    if (hint.includes('наборазаписей') || hint === 'recordsetmodule') return 'RecordSetModule.bsl';
    if (hint === 'модуль' || hint === 'module') return 'Module.bsl';
    return null;
  }

  private metaNameToBslPath(basePath: string, metaName: string, propertyId: string): string | undefined {
    const parts = metaName.split('.');
    if (parts[0] === 'Configuration') {
      const pid = propertyId.toLowerCase();
      if (pid === MODULE_PROPERTY_IDS.MANAGED_APPLICATION_MODULE) return path.join(basePath, 'Ext', 'ManagedApplicationModule.bsl');
      if (pid === MODULE_PROPERTY_IDS.ORDINARY_APPLICATION_MODULE) return path.join(basePath, 'Ext', 'OrdinaryApplicationModule.bsl');
      if (pid === MODULE_PROPERTY_IDS.SESSION_MODULE) return path.join(basePath, 'Ext', 'SessionModule.bsl');
      if (pid === MODULE_PROPERTY_IDS.EXTERNAL_CONNECTION_MODULE) return path.join(basePath, 'Ext', 'ExternalConnectionModule.bsl');
      return undefined;
    }
    const folder = RU_CATEGORY_TO_FOLDER[parts[0].toLowerCase()];
    if (!folder || parts.length < 2) return undefined;
    if (parts.length >= 4 && parts[2] === 'Form') {
      return path.join(basePath, folder, parts[1], 'Forms', parts[3], 'Ext', 'Form', 'Module.bsl');
    }
    if (parts.length >= 4 && parts[2] === 'Command') {
      return path.join(basePath, folder, parts[1], 'Commands', parts[3], 'Ext', 'CommandModule.bsl');
    }
    if (folder === 'CommonForms') return path.join(basePath, 'CommonForms', parts[1], 'Ext', 'Form', 'Module.bsl');
    if (folder === 'CommonCommands') return path.join(basePath, 'CommonCommands', parts[1], 'Ext', 'CommandModule.bsl');
    const bsl = this.propertyIdToBslFileName(propertyId);
    return bsl ? path.join(basePath, folder, parts[1], 'Ext', bsl) : undefined;
  }
}
