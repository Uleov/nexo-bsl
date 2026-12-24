import http from 'http';
import https from 'https';
import crypto from 'crypto';
import { XMLParser } from 'fast-xml-parser';
import {
  DebugBreakOnErrorSettings,
  DebugCalcPathStep,
  DebugStackFrame,
  DebugVariable,
} from './types';

export const NS_BASE = 'http://v8.1c.ru/8.3/debugger/debugBaseData';
export const NS_RDBG = 'http://v8.1c.ru/8.3/debugger/debugRDBGRequestResponse';
export const NS_BP = 'http://v8.1c.ru/8.3/debugger/debugBreakpoints';
export const NS_CALC = 'http://v8.1c.ru/8.3/debugger/debugCalculations';
export const NS_RTE = 'http://v8.1c.ru/8.3/debugger/debugRTEFilter';
export const NS_AUTO = 'http://v8.1c.ru/8.3/debugger/debugAutoAttach';
export const NS_XSI = 'http://www.w3.org/2001/XMLSchema-instance';

export type RdbgStepAction = 'Continue' | 'Step' | 'StepIn' | 'StepOut';

export interface RdbgModuleBreakpoints {
  objectId: string;
  propertyId: string;
  version: string;
  moduleType: 'ConfigModule' | 'ExtensionModule' | 'ExtMDModule';
  extensionName: string;
  url?: string;
  extId?: string;
  breakpoints: {
    line: number;
    isActive: boolean;
    condition?: string;
    hitCount?: number;
    hitCountVariant?: number;
    temp?: boolean;
  }[];
}

export interface RdbgRawTarget {
  id: string;
  seanceId: string;
  seanceNo: number;
  infoBaseAlias: string;
  userName: string;
  targetType: string;
  state?: string;
  targetIDStr?: string;
}

export interface RdbgParsedEval {
  state: string;
  expressionResultId: string;
  error?: string;
  rootValue?: DebugVariable;
  children: DebugVariable[];
}

export interface RdbgPingEvent {
  kind: string;
  cmdId: string;
  targetId?: string;
  targetIDStr?: string;
  targetType?: string;
  seanceNo?: number;
  userName?: string;
  stopByBP?: boolean;
  state?: string;
  exceptionText?: string;
  callStack?: DebugStackFrame[];
  evalResult?: RdbgParsedEval;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  isArray: (name) =>
    [
      'result',
      'id',
      'item',
      'callStack',
      'calculationResult',
      'valueOfContextPropInfo',
      'valueOfCollectionInfo',
      'valueOfEnumInfo',
      'targetType',
      'strTemplate',
    ].includes(name),
});

function escXml(val: string): string {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeBase64Utf8(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  const s = String(raw).replace(/\s+/g, '');
  if (!s) return '';
  try {
    return Buffer.from(s, 'base64').toString('utf8');
  } catch {
    return String(raw);
  }
}

function asStr(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'object' && '#text' in (raw as Record<string, unknown>)) {
    return String((raw as Record<string, unknown>)['#text'] ?? '');
  }
  return String(raw);
}

function asBool(raw: unknown): boolean {
  const s = asStr(raw).trim().toLowerCase();
  return s === 'true' || s === '1';
}

function asArr<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

export function translateTargetType(t: string): string {
  switch (t) {
    case 'ManagedClient':
      return 'Тонкий клиент';
    case 'Client':
      return 'Толстый клиент';
    case 'ServerEmulation':
      return 'Серверный контекст файловой базы';
    case 'Server':
      return 'Сервер 1С';
    case 'WEBClient':
      return 'Веб-клиент';
    case 'JOB':
      return 'Фоновое задание';
    case 'JobFileMode':
      return 'Фоновое задание (файл)';
    case 'HTTPService':
      return 'HTTP-сервис';
    case 'WEBService':
      return 'Веб-сервис';
    case 'OData':
      return 'OData';
    case 'COMConnector':
      return 'Внешнее соединение';
    case 'MobileClient':
    case 'MobileManagedClient':
      return 'Мобильный клиент';
    case 'MobileServer':
      return 'Мобильный сервер';
    default:
      return t || 'Предмет отладки';
  }
}

function parsePresentationHeader(pres: string): { moduleName: string; methodName: string } {
  const clean = (pres || '').trim();
  if (!clean) return { moduleName: '', methodName: '' };
  const parenIdx = clean.indexOf('(');
  const head = (parenIdx >= 0 ? clean.slice(0, parenIdx) : clean).trim();
  const args = parenIdx >= 0 ? clean.slice(parenIdx) : '()';
  const lastDot = head.lastIndexOf('.');
  if (lastDot > 0) {
    return {
      moduleName: head.slice(0, lastDot),
      methodName: `${head.slice(lastDot + 1)}${args}`,
    };
  }
  return { moduleName: head, methodName: clean };
}

function decodeValueInfo(
  valueInfo: Record<string, unknown> | undefined,
  name: string,
  pathSteps: DebugCalcPathStep[],
  isWritable?: boolean
): DebugVariable {
  if (!valueInfo) {
    return {
      name,
      typeName: 'Неопределено',
      value: 'Неопределено',
      expandable: false,
      path: pathSteps,
      isWritable,
    };
  }
  const typeName = asStr(valueInfo.typeName) || 'Неопределено';
  const pres = decodeBase64Utf8(valueInfo.pres);
  const isExpandable = asBool(valueInfo.isExpandable);
  const isContext = asBool(valueInfo.isSupportIContext);
  const isCollection = asBool(valueInfo.isIIndexedCollectionRO) || asBool(valueInfo.isSupportICollection);
  const isEnum = asBool(valueInfo.isSupportIEnumValue) || asBool(valueInfo.isSupportIEnum);
  const collSizeRaw = asStr(valueInfo.collectionSize);
  const collectionSize = collSizeRaw ? Number(collSizeRaw) : undefined;

  let value = pres;
  if (!value) {
    if (valueInfo.valueBoolean !== undefined) {
      value = asBool(valueInfo.valueBoolean) ? 'Истина' : 'Ложь';
    } else if (valueInfo.valueDecimal !== undefined) {
      value = asStr(valueInfo.valueDecimal);
    } else if (valueInfo.valueDateTime !== undefined) {
      value = asStr(valueInfo.valueDateTime);
    } else if (valueInfo.valueString !== undefined) {
      value = decodeBase64Utf8(valueInfo.valueString);
    } else if (valueInfo.value !== undefined) {
      value = decodeBase64Utf8(valueInfo.value);
    } else if (typeName === 'Неопределено' || typeName === 'Undefined') {
      value = 'Неопределено';
    } else if (typeName === 'Null') {
      value = 'Null';
    } else if (collectionSize !== undefined && Number.isFinite(collectionSize)) {
      value = `${typeName} (${collectionSize})`;
    } else {
      value = typeName;
    }
  }

  return {
    name,
    typeName,
    value,
    expandable: isExpandable || isContext || isCollection || isEnum,
    isContext,
    isCollection,
    isEnum,
    isWritable,
    collectionSize: Number.isFinite(collectionSize) ? collectionSize : undefined,
    path: pathSteps,
  };
}

function parseEvalPayload(
  payload: Record<string, unknown>,
  basePath: DebugCalcPathStep[],
  rootName = ''
): RdbgParsedEval {
  const state = asStr(payload.evalResultState);
  const expressionResultId = asStr(payload.expressionResultID);
  const excRaw = asStr(payload.exceptionStr);
  const error = excRaw ? decodeBase64Utf8(excRaw) : undefined;
  const rvi = payload.resultValueInfo as Record<string, unknown> | undefined;
  const rootValue = rvi
    ? decodeValueInfo(rvi, rootName, basePath)
    : error
      ? {
          name: rootName,
          typeName: 'Ошибка',
          value: error,
          expandable: false,
          isError: true,
          path: basePath,
        }
      : undefined;

  const children: DebugVariable[] = [];
  const calcResults = asArr(payload.calculationResult as Record<string, unknown> | Record<string, unknown>[]);

  for (const calc of calcResults) {
    if (!calc || typeof calc !== 'object') continue;

    // 1. Context properties (object fields, local variables, structure properties)
    const propInfos = asArr(calc.valueOfContextPropInfo as Record<string, unknown> | Record<string, unknown>[]);
    for (const item of propInfos) {
      if (!item || typeof item !== 'object') continue;
      const propInfo = item.propInfo as Record<string, unknown> | undefined;
      const valueInfo = item.valueInfo as Record<string, unknown> | undefined;
      const propName = asStr(propInfo?.propName);
      if (!propName) continue;
      const isReaded = propInfo?.isReaded === undefined ? true : asBool(propInfo.isReaded);
      const isWritable = propInfo?.isWritable !== undefined ? asBool(propInfo.isWritable) : undefined;
      const childPath: DebugCalcPathStep[] =
        basePath.length === 0
          ? [{ itemType: 'expression', expression: propName }]
          : [...basePath, { itemType: 'property', property: propName }];

      if (isReaded) {
        children.push(decodeValueInfo(valueInfo, propName, childPath, isWritable));
      } else {
        const errStr = decodeBase64Utf8(propInfo?.errorStr) || asStr(propInfo?.errorStr) || 'Не удалось прочитать';
        children.push({
          name: propName,
          typeName: 'Ошибка',
          value: errStr,
          expandable: false,
          isError: true,
          path: childPath,
        });
      }
    }

    // 2. Collection elements (Array, ValueTable, ValueList, Map, etc.)
    const collInfos = asArr(calc.valueOfCollectionInfo as Record<string, unknown> | Record<string, unknown>[]);
    for (let i = 0; i < collInfos.length; i++) {
      const item = collInfos[i];
      if (!item || typeof item !== 'object') continue;
      const idxRaw = asStr(item.index);
      const idx = idxRaw !== '' ? Number(idxRaw) : i;
      const valueInfo = (item.valueInfo ?? item.valueOfCollectionInfo ?? item) as Record<string, unknown>;
      const childPath: DebugCalcPathStep[] = [...basePath, { itemType: 'index', index: idx }];
      children.push(decodeValueInfo(valueInfo, `[${idx}]`, childPath));
    }

    // 3. Enum items
    const enumInfos = asArr(calc.valueOfEnumInfo as Record<string, unknown> | Record<string, unknown>[]);
    for (let i = 0; i < enumInfos.length; i++) {
      const item = enumInfos[i];
      if (!item || typeof item !== 'object') continue;
      const valueInfo = (item.valueInfo ?? item) as Record<string, unknown>;
      const childPath: DebugCalcPathStep[] = [...basePath, { itemType: 'index', index: i }];
      children.push(decodeValueInfo(valueInfo, `[${i}]`, childPath));
    }
  }

  return {
    state,
    expressionResultId,
    error,
    rootValue,
    children,
  };
}

export class RdbgClient {
  private baseUrl: URL;
  private httpAgent: http.Agent | https.Agent;
  private pingAgent: http.Agent | https.Agent;

  constructor(urlStr: string) {
    this.baseUrl = new URL(urlStr.replace(/\/+$/, ''));
    const isHttps = this.baseUrl.protocol === 'https:';
    this.httpAgent = isHttps
      ? new https.Agent({ keepAlive: true, maxSockets: 8 })
      : new http.Agent({ keepAlive: true, maxSockets: 8 });
    this.pingAgent = isHttps
      ? new https.Agent({ keepAlive: true, maxSockets: 2 })
      : new http.Agent({ keepAlive: true, maxSockets: 2 });
  }

  destroy(): void {
    try { this.httpAgent.destroy(); } catch {}
    try { this.pingAgent.destroy(); } catch {}
  }

  getUrl(): string {
    return this.baseUrl.origin;
  }

  private post(
    cmd: string,
    innerXml: string,
    opts?: { endpoint?: string; extraNs?: string; extraQuery?: string; timeoutMs?: number }
  ): Promise<{ status: number; body: string }> {
    const endpoint = opts?.endpoint ?? 'rdbg';
    const extraNs = opts?.extraNs ?? '';
    const extraQuery = opts?.extraQuery ?? '';
    const timeoutMs = opts?.timeoutMs ?? 15000;

    const xml =
      '\uFEFF<?xml version="1.0" encoding="UTF-8"?>' +
      `<request xmlns="${NS_BASE}" xmlns:debugRDBGRequestResponse="${NS_RDBG}"${extraNs}` +
      ` xmlns:v8="http://v8.1c.ru/8.1/data/core" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="${NS_XSI}">` +
      innerXml +
      '</request>';
    const buf = Buffer.from(xml, 'utf8');
    const isHttps = this.baseUrl.protocol === 'https:';
    const transport = isHttps ? https : http;

    return new Promise((resolve, reject) => {
      const req = transport.request(
        {
          hostname: this.baseUrl.hostname,
          port: this.baseUrl.port ? Number(this.baseUrl.port) : isHttps ? 443 : 80,
          path: `${this.baseUrl.pathname.replace(/\/+$/, '')}/e1crdbg/${endpoint}?cmd=${encodeURIComponent(cmd)}${extraQuery}`,
          method: 'POST',
          agent: cmd === 'pingDebugUIParams' ? this.pingAgent : this.httpAgent,
          headers: {
            Accept: 'application/xml',
            'Accept-Charset': 'utf-8',
            'Content-Type': 'application/xml; charset=utf-8',
            'Content-Length': buf.length,
            'User-Agent': '1CV8',
            Connection: 'keep-alive',
          },
          timeout: timeoutMs,
        },
        (res) => {
          const status = res.statusCode || 0;
          if (status === 204) {
            res.resume();
            resolve({ status: 204, body: '' });
            return;
          }
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => {
            resolve({ status, body: Buffer.concat(chunks).toString('utf8') });
          });
        }
      );

      req.on('timeout', () => {
        req.destroy(new Error(`RDBG timeout (${cmd})`));
      });
      req.on('error', reject);
      req.write(buf);
      req.end();
    });
  }

  private envelope(alias: string, uiId: string, inner = ''): string {
    return (
      `<debugRDBGRequestResponse:infoBaseAlias>${escXml(alias)}</debugRDBGRequestResponse:infoBaseAlias>` +
      `<debugRDBGRequestResponse:idOfDebuggerUI>${escXml(uiId)}</debugRDBGRequestResponse:idOfDebuggerUI>` +
      inner
    );
  }

  private parseRoot(xml: string): Record<string, unknown> | null {
    const trimmed = xml.replace(/^\uFEFF/, '').trim();
    if (!trimmed) return null;
    try {
      const parsed = xmlParser.parse(trimmed) as Record<string, unknown>;
      const rootKey = Object.keys(parsed).find((k) => k !== '?xml');
      if (!rootKey) return null;
      const root = parsed[rootKey];
      return root && typeof root === 'object' ? (root as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  async test(): Promise<boolean> {
    try {
      const res = await this.post('test', '', { endpoint: 'rdbgTest', timeoutMs: 3000 });
      return res.status === 200;
    } catch {
      return false;
    }
  }

  async attachDebugUI(
    alias: string,
    uiId: string,
    password?: string
  ): Promise<{ ok: boolean; result: string; raw?: string }> {
    let creds = '';
    if (password) {
      creds += `<debugRDBGRequestResponse:credentials>${Buffer.from(password, 'utf8').toString('base64')}</debugRDBGRequestResponse:credentials>`;
    }
    const inner = this.envelope(
      alias,
      uiId,
      creds +
        '<debugRDBGRequestResponse:options>' +
        '<debugRDBGRequestResponse:foregroundAbility>true</debugRDBGRequestResponse:foregroundAbility>' +
        '</debugRDBGRequestResponse:options>'
    );
    const res = await this.post('attachDebugUI', inner);
    const root = this.parseRoot(res.body);
    const results = asArr(root?.result);
    const resultStr = asStr(results[0] ?? '');
    const ok = res.status === 200 && resultStr.toLowerCase().includes('registered') && !resultStr.toLowerCase().includes('notregistered');
    return { ok, result: resultStr || `HTTP ${res.status}`, raw: res.body };
  }

  async detachDebugUI(alias: string, uiId: string): Promise<void> {
    await this.post('detachDebugUI', this.envelope(alias, uiId), { timeoutMs: 4000 }).catch(() => {});
  }

  async initSettings(alias: string, uiId: string): Promise<void> {
    const res = await this.post('initSettings', this.envelope(alias, uiId, '<debugRDBGRequestResponse:data/>'));
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`initSettings failed: HTTP ${res.status} ${res.body.slice(0, 300)}`);
    }
  }

  async setAutoAttachSettings(alias: string, uiId: string, targetTypes: string[]): Promise<void> {
    const body = targetTypes
      .map((t) => `<debugAutoAttach:targetType>${escXml(t)}</debugAutoAttach:targetType>`)
      .join('');
    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:autoAttachSettings>${body}</debugRDBGRequestResponse:autoAttachSettings>`
    );
    const res = await this.post('setAutoAttachSettings', inner, {
      extraNs: ` xmlns:debugAutoAttach="${NS_AUTO}"`,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`setAutoAttachSettings failed: HTTP ${res.status}`);
    }
  }

  async getDbgTargets(alias: string, uiId: string): Promise<RdbgRawTarget[]> {
    const res = await this.post('getDbgTargets', this.envelope(alias, uiId));
    if (res.status !== 200 || !res.body.trim()) return [];
    const root = this.parseRoot(res.body);
    if (!root) return [];
    const rawList = [...asArr(root.id), ...asArr(root.item)] as Record<string, unknown>[];
    return rawList
      .filter((x) => x && typeof x === 'object')
      .map((item) => {
        const inner = (item.targetID as Record<string, unknown> | undefined) ?? item;
        const idVal = Array.isArray(inner.id) ? asStr(inner.id[0]) : asStr(inner.id);
        return {
          id: idVal,
          seanceId: asStr(inner.seanceId),
          seanceNo: Number(asStr(inner.seanceNo) || 0),
          infoBaseAlias: asStr(inner.infoBaseAlias) || alias,
          userName: asStr(inner.userName),
          targetType: asStr(inner.targetType) || 'Server',
          state: asStr(item.state) || undefined,
          targetIDStr: asStr(item.targetIDStr) || undefined,
        };
      })
      .filter((t) => Boolean(t.id));
  }

  async getDbgAllTargetStates(alias: string, uiId: string): Promise<RdbgRawTarget[]> {
    const res = await this.post('getDbgAllTargetStates', this.envelope(alias, uiId));
    if (res.status !== 200 || !res.body.trim()) return [];
    const root = this.parseRoot(res.body);
    if (!root) return [];
    const items = asArr(root.item) as Record<string, unknown>[];
    return items
      .filter((x) => x && typeof x === 'object')
      .map((item) => {
        const inner = (item.targetID as Record<string, unknown> | undefined) ?? item;
        const idVal = Array.isArray(inner.id) ? asStr(inner.id[0]) : asStr(inner.id);
        return {
          id: idVal,
          seanceId: asStr(inner.seanceId),
          seanceNo: Number(asStr(inner.seanceNo) || 0),
          infoBaseAlias: asStr(inner.infoBaseAlias) || alias,
          userName: asStr(inner.userName),
          targetType: asStr(inner.targetType) || 'Server',
          state: asStr(item.state) || undefined,
          targetIDStr: asStr(item.targetIDStr) || undefined,
        };
      })
      .filter((t) => Boolean(t.id));
  }

  async attachDetachTargets(alias: string, uiId: string, targetIds: string[], attach: boolean): Promise<void> {
    if (targetIds.length === 0) return;
    const idsXml = targetIds
      .map((tid) => `<debugRDBGRequestResponse:id><id>${escXml(tid)}</id></debugRDBGRequestResponse:id>`)
      .join('');
    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:attach>${attach ? 'true' : 'false'}</debugRDBGRequestResponse:attach>${idsXml}`
    );
    const res = await this.post('attachDetachDbgTargets', inner);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`attachDetachDbgTargets failed: HTTP ${res.status}`);
    }
  }

  async setBreakpoints(alias: string, uiId: string, modules: RdbgModuleBreakpoints[]): Promise<void> {
    const modulesXml = modules
      .filter((m) => m.breakpoints.length > 0)
      .map((m) => {
        let idXml = '<debugBreakpoints:id>';
        if (m.moduleType === 'ExtensionModule' && m.extensionName) {
          idXml += `<type>ExtensionModule</type><extensionName>${escXml(m.extensionName)}</extensionName>`;
        } else if (m.moduleType === 'ExtMDModule') {
          idXml += `<type>ExtMDModule</type>`;
          if (m.url) {
            idXml += `<URL>${escXml(m.url)}</URL>`;
          }
        }
        idXml += `<objectID>${escXml(m.objectId)}</objectID>`;
        idXml += `<propertyID>${escXml(m.propertyId)}</propertyID>`;
        if (m.extId) {
          idXml += `<extId>${escXml(m.extId)}</extId>`;
        }
        idXml += `<version>${escXml(m.version || '0000000000000000000000000000000000000000')}</version>`;
        idXml += '</debugBreakpoints:id>';

        const bpsXml = m.breakpoints
          .map((bp) => {
            const hasCond = Boolean(bp.condition && bp.condition.trim());
            const hasHit = Boolean(bp.hitCount && bp.hitCount > 0);
            let node = `<debugBreakpoints:bpInfo>`;
            node += `<debugBreakpoints:line>${Math.max(1, Math.floor(bp.line))}</debugBreakpoints:line>`;
            node += `<debugBreakpoints:isActive>${bp.isActive ? 'true' : 'false'}</debugBreakpoints:isActive>`;
            node += `<debugBreakpoints:breakOnCondition>${hasCond ? 'true' : 'false'}</debugBreakpoints:breakOnCondition>`;
            if (hasCond) {
              node += `<debugBreakpoints:condition>${escXml(bp.condition!.trim())}</debugBreakpoints:condition>`;
            }
            node += `<debugBreakpoints:breakOnHitCount>${hasHit ? 'true' : 'false'}</debugBreakpoints:breakOnHitCount>`;
            if (hasHit) {
              node += `<debugBreakpoints:hitCountVariant>${bp.hitCountVariant ?? 0}</debugBreakpoints:hitCountVariant>`;
              node += `<debugBreakpoints:hitCount>${Math.max(1, Math.floor(bp.hitCount!))}</debugBreakpoints:hitCount>`;
            } else {
              node += `<debugBreakpoints:hitCount>1</debugBreakpoints:hitCount>`;
            }
            if (bp.temp) {
              node += `<debugBreakpoints:temp>true</debugBreakpoints:temp>`;
            }
            node += `</debugBreakpoints:bpInfo>`;
            return node;
          })
          .join('');

        return `<debugBreakpoints:moduleBPInfo>${idXml}${bpsXml}</debugBreakpoints:moduleBPInfo>`;
      })
      .join('');

    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:bpWorkspace>${modulesXml}</debugRDBGRequestResponse:bpWorkspace>`
    );
    const res = await this.post('setBreakpoints', inner, {
      extraNs: ` xmlns:debugBreakpoints="${NS_BP}"`,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`setBreakpoints failed: HTTP ${res.status} ${res.body.slice(0, 300)}`);
    }
  }

  async setBreakOnRTE(alias: string, uiId: string, settings: DebugBreakOnErrorSettings): Promise<void> {
    const items = (settings.patterns || [])
      .filter((p) => p.str.trim())
      .map(
        (p) =>
          `<debugRTEFilter:strTemplate>` +
          `<debugRTEFilter:include>${p.include ? 'true' : 'false'}</debugRTEFilter:include>` +
          `<debugRTEFilter:str>${escXml(p.str)}</debugRTEFilter:str>` +
          `</debugRTEFilter:strTemplate>`
      )
      .join('');
    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:state>` +
        `<debugRTEFilter:stopOnErrors>${settings.stopOnErrors ? 'true' : 'false'}</debugRTEFilter:stopOnErrors>` +
        `<debugRTEFilter:analyzeErrorStr>${settings.analyzeErrorStr ? 'true' : 'false'}</debugRTEFilter:analyzeErrorStr>` +
        items +
        `</debugRDBGRequestResponse:state>`
    );
    const res = await this.post('setBreakOnRTE', inner, {
      extraNs: ` xmlns:debugRTEFilter="${NS_RTE}"`,
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`setBreakOnRTE failed: HTTP ${res.status}`);
    }
  }

  async setBreakOnNextStatement(alias: string, uiId: string): Promise<void> {
    await this.post('setBreakOnNextStatement', this.envelope(alias, uiId));
  }

  async clearBreakOnNextStatement(alias: string, uiId: string): Promise<void> {
    await this.post('clearBreakOnNextStatement', this.envelope(alias, uiId));
  }

  async step(alias: string, uiId: string, targetId: string, action: RdbgStepAction): Promise<void> {
    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:targetID><id>${escXml(targetId)}</id></debugRDBGRequestResponse:targetID>` +
        `<debugRDBGRequestResponse:action>${action}</debugRDBGRequestResponse:action>`
    );
    const res = await this.post('step', inner);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`step(${action}) failed: HTTP ${res.status}`);
    }
  }

  async terminateTarget(alias: string, uiId: string, targetId: string): Promise<void> {
    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:targetID><id>${escXml(targetId)}</id></debugRDBGRequestResponse:targetID>`
    );
    await this.post('terminateDbgTarget', inner).catch(() => {});
  }

  async evalLocalVariables(
    alias: string,
    uiId: string,
    targetId: string,
    stackLevel = 0
  ): Promise<{ syncResult: RdbgParsedEval | null; expressionResultId: string }> {
    const resultId = crypto.randomUUID();
    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:calcWaitingTime>100</debugRDBGRequestResponse:calcWaitingTime>` +
        `<debugRDBGRequestResponse:targetID><id>${escXml(targetId)}</id></debugRDBGRequestResponse:targetID>` +
        `<debugRDBGRequestResponse:expr>` +
        `<debugCalculations:stackLevel>${Math.max(0, stackLevel)}</debugCalculations:stackLevel>` +
        `<debugCalculations:srcCalcInfo>` +
        `<debugCalculations:expressionID>${crypto.randomUUID()}</debugCalculations:expressionID>` +
        `<debugCalculations:expressionResultID>${resultId}</debugCalculations:expressionResultID>` +
        `<debugCalculations:interfaces>context</debugCalculations:interfaces>` +
        `</debugCalculations:srcCalcInfo>` +
        `<debugCalculations:presOptions><debugCalculations:maxTextSize>307200</debugCalculations:maxTextSize></debugCalculations:presOptions>` +
        `</debugRDBGRequestResponse:expr>`
    );
    const res = await this.post('evalLocalVariables', inner, {
      extraNs: ` xmlns:debugCalculations="${NS_CALC}"`,
    });
    const root = this.parseRoot(res.body);
    const first = asArr(root?.result)[0] as Record<string, unknown> | undefined;
    if (first && typeof first === 'object' && asStr(first.evalResultState)) {
      return { syncResult: parseEvalPayload(first, [], 'Локальные'), expressionResultId: resultId };
    }
    return { syncResult: null, expressionResultId: resultId };
  }

  async evalExpr(
    alias: string,
    uiId: string,
    targetId: string,
    pathSteps: DebugCalcPathStep[],
    stackLevel = 0,
    interfaces: ('context' | 'collection' | 'enum')[] = ['context', 'collection', 'enum']
  ): Promise<{ syncResult: RdbgParsedEval | null; expressionResultId: string }> {
    const resultId = crypto.randomUUID();
    const calcItemsXml = pathSteps
      .map((step) => {
        if (step.itemType === 'expression') {
          return (
            `<debugCalculations:calcItem>` +
            `<debugCalculations:itemType>expression</debugCalculations:itemType>` +
            `<debugCalculations:expression>${escXml(step.expression ?? '')}</debugCalculations:expression>` +
            `</debugCalculations:calcItem>`
          );
        }
        if (step.itemType === 'property') {
          return (
            `<debugCalculations:calcItem>` +
            `<debugCalculations:itemType>property</debugCalculations:itemType>` +
            `<debugCalculations:property>${escXml(step.property ?? '')}</debugCalculations:property>` +
            `</debugCalculations:calcItem>`
          );
        }
        return (
          `<debugCalculations:calcItem>` +
          `<debugCalculations:itemType>index</debugCalculations:itemType>` +
          `<debugCalculations:index>${Math.max(0, step.index ?? 0)}</debugCalculations:index>` +
          `</debugCalculations:calcItem>`
        );
      })
      .join('');

    const primaryInterface = interfaces[0] ?? 'context';
    const interfacesXml = `<debugCalculations:interfaces>${primaryInterface}</debugCalculations:interfaces>`;

    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:calcWaitingTime>100</debugRDBGRequestResponse:calcWaitingTime>` +
        `<debugRDBGRequestResponse:targetID><id>${escXml(targetId)}</id></debugRDBGRequestResponse:targetID>` +
        `<debugRDBGRequestResponse:expr>` +
        `<debugCalculations:stackLevel>${Math.max(0, stackLevel)}</debugCalculations:stackLevel>` +
        `<debugCalculations:srcCalcInfo>` +
        `<debugCalculations:expressionID>${crypto.randomUUID()}</debugCalculations:expressionID>` +
        `<debugCalculations:expressionResultID>${resultId}</debugCalculations:expressionResultID>` +
        calcItemsXml +
        interfacesXml +
        `</debugCalculations:srcCalcInfo>` +
        `<debugCalculations:presOptions><debugCalculations:maxTextSize>307200</debugCalculations:maxTextSize></debugCalculations:presOptions>` +
        `</debugRDBGRequestResponse:expr>`
    );

    const res = await this.post('evalExpr', inner, {
      extraNs: ` xmlns:debugCalculations="${NS_CALC}"`,
    });
    const root = this.parseRoot(res.body);
    const first = asArr(root?.result)[0] as Record<string, unknown> | undefined;
    const rootLabel = pathSteps[pathSteps.length - 1]?.property ?? pathSteps[0]?.expression ?? '';
    if (first && typeof first === 'object' && asStr(first.evalResultState)) {
      return { syncResult: parseEvalPayload(first, pathSteps, rootLabel), expressionResultId: resultId };
    }
    return { syncResult: null, expressionResultId: resultId };
  }

  async modifyValue(
    alias: string,
    uiId: string,
    targetId: string,
    pathSteps: DebugCalcPathStep[],
    valueExpression: string,
    stackLevel = 0
  ): Promise<RdbgParsedEval | null> {
    const resultId = crypto.randomUUID();
    const calcItemsXml = pathSteps
      .map((step) => {
        if (step.itemType === 'expression') {
          return (
            `<debugCalculations:calcItem>` +
            `<debugCalculations:itemType>expression</debugCalculations:itemType>` +
            `<debugCalculations:expression>${escXml(step.expression ?? '')}</debugCalculations:expression>` +
            `</debugCalculations:calcItem>`
          );
        }
        if (step.itemType === 'property') {
          return (
            `<debugCalculations:calcItem>` +
            `<debugCalculations:itemType>property</debugCalculations:itemType>` +
            `<debugCalculations:property>${escXml(step.property ?? '')}</debugCalculations:property>` +
            `</debugCalculations:calcItem>`
          );
        }
        return (
          `<debugCalculations:calcItem>` +
          `<debugCalculations:itemType>index</debugCalculations:itemType>` +
          `<debugCalculations:index>${Math.max(0, step.index ?? 0)}</debugCalculations:index>` +
          `</debugCalculations:calcItem>`
        );
      })
      .join('');

    const inner = this.envelope(
      alias,
      uiId,
      `<debugRDBGRequestResponse:targetID><id>${escXml(targetId)}</id></debugRDBGRequestResponse:targetID>` +
        `<debugRDBGRequestResponse:modifyDataPath>` +
        `<debugCalculations:stackLevel>${Math.max(0, stackLevel)}</debugCalculations:stackLevel>` +
        `<debugCalculations:srcCalcInfo>` +
        `<debugCalculations:expressionID>${crypto.randomUUID()}</debugCalculations:expressionID>` +
        `<debugCalculations:expressionResultID>${resultId}</debugCalculations:expressionResultID>` +
        calcItemsXml +
        `<debugCalculations:interfaces>context</debugCalculations:interfaces>` +
        `</debugCalculations:srcCalcInfo>` +
        `<debugCalculations:presOptions><debugCalculations:maxTextSize>307200</debugCalculations:maxTextSize></debugCalculations:presOptions>` +
        `</debugRDBGRequestResponse:modifyDataPath>` +
        `<debugRDBGRequestResponse:newValueInfo>` +
        `<debugCalculations:variant>expr</debugCalculations:variant>` +
        `<debugCalculations:valueExpression>${escXml(valueExpression)}</debugCalculations:valueExpression>` +
        `</debugRDBGRequestResponse:newValueInfo>` +
        `<debugRDBGRequestResponse:timeout>5000</debugRDBGRequestResponse:timeout>`
    );

    const res = await this.post('modifyValue', inner, {
      extraNs: ` xmlns:debugCalculations="${NS_CALC}"`,
    });
    const root = this.parseRoot(res.body);
    const nvs = (root?.newValueState ?? asArr(root?.result)[0]) as Record<string, unknown> | undefined;
    if (nvs && typeof nvs === 'object') {
      return parseEvalPayload(nvs, pathSteps);
    }
    if (root && asBool(root.processed)) {
      return { state: 'correctly', expressionResultId: resultId, children: [] };
    }
    if (root && root.errorDescr) {
      return {
        state: 'withErrors',
        expressionResultId: resultId,
        error: decodeBase64Utf8(root.errorDescr) || asStr(root.errorDescr),
        children: [],
      };
    }
    return null;
  }

  async ping(alias: string, uiId: string): Promise<RdbgPingEvent[]> {
    // Omitting "&str" makes dbgs return full <targetID><id>...</id> objects instead of only opaque base64 targetIDStr
    const res = await this.post('pingDebugUIParams', this.envelope(alias, uiId), {
      extraQuery: `&dbgui=${encodeURIComponent(uiId)}`,
      timeoutMs: 10000,
    });
    if (res.status === 204 || !res.body.trim()) return [];
    const root = this.parseRoot(res.body);
    if (!root) return [];

    const rawEvents = asArr(root.result) as Record<string, unknown>[];
    const events: RdbgPingEvent[] = [];

    for (const ev of rawEvents) {
      if (!ev || typeof ev !== 'object') continue;
      const xsiType = asStr(ev['@_type']);
      const kind = xsiType.includes(':') ? xsiType.split(':').pop() || '' : xsiType;
      const cmdId = asStr(ev.cmdID || ev.cmdId);
      const targetIDObj = ev.targetID as Record<string, unknown> | undefined;
      const rawIdField = targetIDObj?.id;
      const targetId = Array.isArray(rawIdField) ? asStr(rawIdField[0]) : asStr(rawIdField);
      const targetIDStr = asStr(ev.targetIDStr);
      const targetType = asStr(targetIDObj?.targetType);
      const seanceNo = targetIDObj?.seanceNo !== undefined ? Number(asStr(targetIDObj.seanceNo)) : undefined;
      const userName = asStr(targetIDObj?.userName) || undefined;

      const parsed: RdbgPingEvent = {
        kind,
        cmdId,
        targetId: targetId || undefined,
        targetIDStr: targetIDStr || undefined,
        targetType: targetType || undefined,
        seanceNo: Number.isFinite(seanceNo) ? seanceNo : undefined,
        userName,
      };

      if (cmdId === 'callStackFormed' || kind === 'DBGUIExtCmdInfoCallStackFormed') {
        parsed.stopByBP = asBool(ev.stopByBP);
        // 1C RDBG returns callStack bottom-to-top (entry caller first, current active frame last).
        // Reverse so index 0 is the current top frame (matching stackLevel=0 in evalLocalVariables/evalExpr).
        const rawFrames = [...(asArr(ev.callStack) as Record<string, unknown>[])].reverse();
        parsed.callStack = rawFrames.map((f, idx) => {
          const mid = (f.moduleID as Record<string, unknown> | undefined) ?? f;
          const presentation = decodeBase64Utf8(f.presentation);
          const { moduleName, methodName } = parsePresentationHeader(presentation);
          return {
            level: idx,
            line: Number(asStr(f.lineNo) || 0),
            presentation,
            methodName: methodName || presentation || `Кадр ${idx + 1}`,
            moduleName: moduleName || asStr(mid.objectID),
            objectId: asStr(mid.objectID).toLowerCase(),
            propertyId: asStr(mid.propertyID).toLowerCase(),
            extensionName: asStr(mid.extensionName) || undefined,
            moduleType: asStr(mid.type) || undefined,
            url: asStr(mid.URL ?? mid.url) || undefined,
            extId: asStr(mid.extId) || undefined,
            version: asStr(mid.version) || undefined,
          };
        });
      } else if (cmdId === 'exprEvaluated' || kind === 'DBGUIExtCmdInfoExprEvaluated') {
        const evalData = (ev.evalExprResBaseData ?? ev) as Record<string, unknown>;
        parsed.evalResult = parseEvalPayload(evalData, []);
      } else if (
        cmdId === 'rteProcessing' ||
        kind === 'DBGUIExtCmdInfoRte' ||
        kind === 'DBGUIExtCmdInfoRTE'
      ) {
        const exc = ev.exception as Record<string, unknown> | undefined;
        const descr = decodeBase64Utf8(exc?.descr ?? ev.descr) || asStr(exc?.descr ?? ev.descr);
        parsed.exceptionText = descr || 'Ошибка времени выполнения 1С';
      } else if (ev.state !== undefined) {
        parsed.state = asStr(ev.state);
      }

      events.push(parsed);
    }

    return events;
  }
}
