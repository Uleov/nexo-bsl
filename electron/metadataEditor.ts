import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import {
  IndexedObject,
  MetadataAttributeProps,
  MetadataCategoryKey,
  MetadataObjectModel,
  MetadataSubsystemEntry,
  MetadataTabularSectionProps,
  SourceSetInfo,
} from './types';
import { format1CType } from './typeFormat';

const UTF8_BOM = '\uFEFF';

const MD_XML_HEADER = `<?xml version="1.0" encoding="UTF-8"?>`;
const MD_ROOT_ATTRS = `xmlns="http://v8.1c.ru/8.3/MDClasses" xmlns:app="http://v8.1c.ru/8.2/managed-application/core" xmlns:cfg="http://v8.1c.ru/8.1/data/enterprise/current-config" xmlns:cmi="http://v8.1c.ru/8.2/managed-application/cmi" xmlns:ent="http://v8.1c.ru/8.1/data/enterprise" xmlns:lf="http://v8.1c.ru/8.2/managed-application/logform" xmlns:style="http://v8.1c.ru/8.1/data/ui/style" xmlns:sys="http://v8.1c.ru/8.1/data/ui/fonts/system" xmlns:v8="http://v8.1c.ru/8.1/data/core" xmlns:v8ui="http://v8.1c.ru/8.1/data/ui" xmlns:web="http://v8.1c.ru/8.1/data/ui/colors/web" xmlns:win="http://v8.1c.ru/8.1/data/ui/colors/windows" xmlns:xen="http://v8.1c.ru/8.3/xcf/enums" xmlns:xpr="http://v8.1c.ru/8.3/xcf/predef" xmlns:xr="http://v8.1c.ru/8.3/xcf/readable" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="2.18"`;

export interface CategoryMetaSpec {
  category: MetadataCategoryKey;
  xmlTag: string;
  ruSingle: string;
  ruPlural: string;
  defaultBaseName: string;
  generatedTypes: { prefix: string; category: string }[];
  modules: { kind: string; label: string; fileName: string }[];
}

export const CATEGORY_SPECS: Partial<Record<MetadataCategoryKey, CategoryMetaSpec>> = {
  Catalogs: {
    category: 'Catalogs',
    xmlTag: 'Catalog',
    ruSingle: 'Справочник',
    ruPlural: 'Справочники',
    defaultBaseName: 'Справочник',
    generatedTypes: [
      { prefix: 'CatalogObject', category: 'Object' },
      { prefix: 'CatalogRef', category: 'Ref' },
      { prefix: 'CatalogSelection', category: 'Selection' },
      { prefix: 'CatalogList', category: 'List' },
      { prefix: 'CatalogManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  Documents: {
    category: 'Documents',
    xmlTag: 'Document',
    ruSingle: 'Документ',
    ruPlural: 'Документы',
    defaultBaseName: 'Документ',
    generatedTypes: [
      { prefix: 'DocumentObject', category: 'Object' },
      { prefix: 'DocumentRef', category: 'Ref' },
      { prefix: 'DocumentSelection', category: 'Selection' },
      { prefix: 'DocumentList', category: 'List' },
      { prefix: 'DocumentManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  CommonModules: {
    category: 'CommonModules',
    xmlTag: 'CommonModule',
    ruSingle: 'Общий модуль',
    ruPlural: 'Общие модули',
    defaultBaseName: 'ОбщийМодуль',
    generatedTypes: [],
    modules: [{ kind: 'Module', label: 'Модуль', fileName: 'Module.bsl' }],
  },
  InformationRegisters: {
    category: 'InformationRegisters',
    xmlTag: 'InformationRegister',
    ruSingle: 'Регистр сведений',
    ruPlural: 'Регистры сведений',
    defaultBaseName: 'РегистрСведений',
    generatedTypes: [
      { prefix: 'InformationRegisterRecord', category: 'Record' },
      { prefix: 'InformationRegisterManager', category: 'Manager' },
      { prefix: 'InformationRegisterSelection', category: 'Selection' },
      { prefix: 'InformationRegisterList', category: 'List' },
      { prefix: 'InformationRegisterRecordSet', category: 'RecordSet' },
      { prefix: 'InformationRegisterRecordKey', category: 'RecordKey' },
      { prefix: 'InformationRegisterRecordManager', category: 'RecordManager' },
    ],
    modules: [
      { kind: 'RecordSetModule', label: 'Модуль набора записей', fileName: 'RecordSetModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  AccumulationRegisters: {
    category: 'AccumulationRegisters',
    xmlTag: 'AccumulationRegister',
    ruSingle: 'Регистр накопления',
    ruPlural: 'Регистры накопления',
    defaultBaseName: 'РегистрНакопления',
    generatedTypes: [
      { prefix: 'AccumulationRegisterRecord', category: 'Record' },
      { prefix: 'AccumulationRegisterManager', category: 'Manager' },
      { prefix: 'AccumulationRegisterSelection', category: 'Selection' },
      { prefix: 'AccumulationRegisterList', category: 'List' },
      { prefix: 'AccumulationRegisterRecordSet', category: 'RecordSet' },
      { prefix: 'AccumulationRegisterRecordKey', category: 'RecordKey' },
    ],
    modules: [
      { kind: 'RecordSetModule', label: 'Модуль набора записей', fileName: 'RecordSetModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  Enums: {
    category: 'Enums',
    xmlTag: 'Enum',
    ruSingle: 'Перечисление',
    ruPlural: 'Перечисления',
    defaultBaseName: 'Перечисление',
    generatedTypes: [
      { prefix: 'EnumRef', category: 'Ref' },
      { prefix: 'EnumManager', category: 'Manager' },
      { prefix: 'EnumList', category: 'List' },
    ],
    modules: [{ kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' }],
  },
  Constants: {
    category: 'Constants',
    xmlTag: 'Constant',
    ruSingle: 'Константа',
    ruPlural: 'Константы',
    defaultBaseName: 'Константа',
    generatedTypes: [
      { prefix: 'ConstantManager', category: 'Manager' },
      { prefix: 'ConstantValueManager', category: 'ValueManager' },
      { prefix: 'ConstantValueKey', category: 'ValueKey' },
    ],
    modules: [
      { kind: 'ValueManagerModule', label: 'Модуль менеджера значения', fileName: 'ValueManagerModule.bsl' },
    ],
  },
  DataProcessors: {
    category: 'DataProcessors',
    xmlTag: 'DataProcessor',
    ruSingle: 'Обработка',
    ruPlural: 'Обработки',
    defaultBaseName: 'Обработка',
    generatedTypes: [
      { prefix: 'DataProcessorObject', category: 'Object' },
      { prefix: 'DataProcessorManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
  Reports: {
    category: 'Reports',
    xmlTag: 'Report',
    ruSingle: 'Отчёт',
    ruPlural: 'Отчёты',
    defaultBaseName: 'Отчет',
    generatedTypes: [
      { prefix: 'ReportObject', category: 'Object' },
      { prefix: 'ReportManager', category: 'Manager' },
    ],
    modules: [
      { kind: 'ObjectModule', label: 'Модуль объекта', fileName: 'ObjectModule.bsl' },
      { kind: 'ManagerModule', label: 'Модуль менеджера', fileName: 'ManagerModule.bsl' },
    ],
  },
};

type OrdNode = Record<string, unknown> & { ':@'?: Record<string, string>; '#text'?: string };

function makeOrderedParser() {
  return new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: false,
    parseTagValue: false,
  });
}

function makeOrderedBuilder() {
  return new XMLBuilder({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    format: true,
    indentBy: '\t',
    suppressEmptyNode: true,
  });
}

function makeObjectParser() {
  return new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
    parseTagValue: false,
  });
}

const tagOf = (n: OrdNode) =>
  Object.keys(n).find((k) => k !== ':@' && k !== '#text' && k !== '?xml');
const chOf = (n: OrdNode, t?: string): OrdNode[] => {
  const k = t ?? tagOf(n);
  return k && Array.isArray(n[k]) ? (n[k] as OrdNode[]) : [];
};
const findCh = (arr: OrdNode[], t: string) => arr.find((c) => tagOf(c) === t);

function asArray<T>(val: T | T[] | undefined): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function getRuText(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'object') {
    const o = node as Record<string, unknown>;
    const items = asArray(o['v8:item'] ?? o['item']);
    for (const it of items) {
      if (it && typeof it === 'object') {
        const io = it as Record<string, unknown>;
        const lang = String(io['v8:lang'] ?? io['lang'] ?? '');
        const content = String(io['v8:content'] ?? io['content'] ?? '');
        if (lang === 'ru' && content) return content;
      }
    }
    const first = items[0] as Record<string, unknown> | undefined;
    if (first) return String(first['v8:content'] ?? first['content'] ?? '');
  }
  return '';
}

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ruXmlTag(tag: string, text: string, indent = '\t\t\t'): string {
  if (!text.trim()) return `${indent}<${tag}/>`;
  return `${indent}<${tag}>\r\n${indent}\t<v8:item>\r\n${indent}\t\t<v8:lang>ru</v8:lang>\r\n${indent}\t\t<v8:content>${escXml(text)}</v8:content>\r\n${indent}\t</v8:item>\r\n${indent}</${tag}>`;
}

function humanizeSynonym(name: string): string {
  const noPrefix = name.replace(/^[А-Яа-яЁёA-Za-z0-9]+_/, '');
  return noPrefix.replace(/([а-яёa-z0-9])([А-ЯЁA-Z])/g, '$1 $2').trim() || name;
}

async function readExtensionPrefix(sourceSetAbsPath: string): Promise<string> {
  const cfgPath = path.join(sourceSetAbsPath, 'Configuration.xml');
  if (!fs.existsSync(cfgPath)) return '';
  try {
    const raw = await fsp.readFile(cfgPath, 'utf8');
    const m = raw.match(/<NamePrefix>([^<]+)<\/NamePrefix>/);
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}

function buildInternalInfoXml(spec: CategoryMetaSpec, name: string): string {
  if (spec.generatedTypes.length === 0) return '';
  const lines = spec.generatedTypes.map(
    (gt) =>
      `\t\t\t<xr:GeneratedType name="${gt.prefix}.${escXml(name)}" category="${gt.category}">\r\n` +
      `\t\t\t\t<xr:TypeId>${crypto.randomUUID()}</xr:TypeId>\r\n` +
      `\t\t\t\t<xr:ValueId>${crypto.randomUUID()}</xr:ValueId>\r\n` +
      `\t\t\t</xr:GeneratedType>`
  );
  return `\t\t<InternalInfo>\r\n${lines.join('\r\n')}\r\n\t\t</InternalInfo>\r\n`;
}

function buildNewObjectXml(spec: CategoryMetaSpec, name: string, synonym: string): string {
  const uuid = crypto.randomUUID();
  const internalInfo = buildInternalInfoXml(spec, name);
  let extraProps = '';
  let childObjects = '\t\t<ChildObjects/>';

  if (spec.category === 'Catalogs') {
    extraProps =
      `\t\t\t<Hierarchical>false</Hierarchical>\r\n` +
      `\t\t\t<HierarchyType>HierarchyFoldersAndItems</HierarchyType>\r\n` +
      `\t\t\t<LimitLevelCount>false</LimitLevelCount>\r\n` +
      `\t\t\t<LevelCount>2</LevelCount>\r\n` +
      `\t\t\t<FoldersOnTop>true</FoldersOnTop>\r\n` +
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<Owners/>\r\n` +
      `\t\t\t<SubordinationUse>ToItems</SubordinationUse>\r\n` +
      `\t\t\t<CodeLength>9</CodeLength>\r\n` +
      `\t\t\t<DescriptionLength>25</DescriptionLength>\r\n` +
      `\t\t\t<CodeType>String</CodeType>\r\n` +
      `\t\t\t<CodeAllowedLength>Variable</CodeAllowedLength>\r\n` +
      `\t\t\t<CodeSeries>WholeCatalog</CodeSeries>\r\n` +
      `\t\t\t<CheckUnique>true</CheckUnique>\r\n` +
      `\t\t\t<Autonumbering>true</Autonumbering>\r\n` +
      `\t\t\t<DefaultPresentation>AsDescription</DefaultPresentation>\r\n` +
      `\t\t\t<Characteristics/>\r\n` +
      `\t\t\t<PredefinedDataUpdate>Auto</PredefinedDataUpdate>\r\n` +
      `\t\t\t<EditType>InDialog</EditType>\r\n` +
      `\t\t\t<QuickChoice>false</QuickChoice>\r\n` +
      `\t\t\t<ChoiceMode>BothWays</ChoiceMode>\r\n` +
      `\t\t\t<InputByString>\r\n` +
      `\t\t\t\t<xr:Field>Catalog.${escXml(name)}.StandardAttribute.Description</xr:Field>\r\n` +
      `\t\t\t\t<xr:Field>Catalog.${escXml(name)}.StandardAttribute.Code</xr:Field>\r\n` +
      `\t\t\t</InputByString>\r\n` +
      `\t\t\t<SearchStringModeOnInputByString>Begin</SearchStringModeOnInputByString>\r\n` +
      `\t\t\t<FullTextSearchOnInputByString>DontUse</FullTextSearchOnInputByString>\r\n` +
      `\t\t\t<ChoiceDataGetModeOnInputByString>Directly</ChoiceDataGetModeOnInputByString>\r\n` +
      `\t\t\t<DefaultObjectForm/>\r\n` +
      `\t\t\t<DefaultFolderForm/>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<DefaultChoiceForm/>\r\n` +
      `\t\t\t<DefaultFolderChoiceForm/>\r\n` +
      `\t\t\t<AuxiliaryObjectForm/>\r\n` +
      `\t\t\t<AuxiliaryFolderForm/>\r\n` +
      `\t\t\t<AuxiliaryListForm/>\r\n` +
      `\t\t\t<AuxiliaryChoiceForm/>\r\n` +
      `\t\t\t<AuxiliaryFolderChoiceForm/>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<BasedOn/>\r\n` +
      `\t\t\t<DataLockFields/>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n` +
      `\t\t\t<FullTextSearch>Use</FullTextSearch>\r\n` +
      `\t\t\t<ObjectPresentation/>\r\n` +
      `\t\t\t<ExtendedObjectPresentation/>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<CreateOnInput>Use</CreateOnInput>\r\n` +
      `\t\t\t<ChoiceHistoryOnInput>Auto</ChoiceHistoryOnInput>\r\n` +
      `\t\t\t<DataHistory>DontUse</DataHistory>\r\n`;
  } else if (spec.category === 'Documents') {
    extraProps =
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<Numerator/>\r\n` +
      `\t\t\t<NumberType>String</NumberType>\r\n` +
      `\t\t\t<NumberLength>9</NumberLength>\r\n` +
      `\t\t\t<NumberAllowedLength>Variable</NumberAllowedLength>\r\n` +
      `\t\t\t<NumberPeriodicity>Nonperiodical</NumberPeriodicity>\r\n` +
      `\t\t\t<CheckUnique>true</CheckUnique>\r\n` +
      `\t\t\t<Autonumbering>true</Autonumbering>\r\n` +
      `\t\t\t<DefaultObjectForm/>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<DefaultChoiceForm/>\r\n` +
      `\t\t\t<AuxiliaryObjectForm/>\r\n` +
      `\t\t\t<AuxiliaryListForm/>\r\n` +
      `\t\t\t<AuxiliaryChoiceForm/>\r\n` +
      `\t\t\t<Posting>Allow</Posting>\r\n` +
      `\t\t\t<RealTimePosting>Allow</RealTimePosting>\r\n` +
      `\t\t\t<RegisterRecordsDeletion>AutoDeleteOnUnpost</RegisterRecordsDeletion>\r\n` +
      `\t\t\t<RegisterRecordsWritingOnPost>WriteSelected</RegisterRecordsWritingOnPost>\r\n` +
      `\t\t\t<SequenceFilling>AutoFill</SequenceFilling>\r\n` +
      `\t\t\t<RegisterRecords/>\r\n` +
      `\t\t\t<PostInPrivilegedMode>true</PostInPrivilegedMode>\r\n` +
      `\t\t\t<UnpostInPrivilegedMode>true</UnpostInPrivilegedMode>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<DataLockFields/>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n` +
      `\t\t\t<FullTextSearch>Use</FullTextSearch>\r\n` +
      `\t\t\t<ObjectPresentation/>\r\n` +
      `\t\t\t<ExtendedObjectPresentation/>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<ChoiceHistoryOnInput>Auto</ChoiceHistoryOnInput>\r\n` +
      `\t\t\t<DataHistory>DontUse</DataHistory>\r\n`;
  } else if (spec.category === 'CommonModules') {
    extraProps =
      `\t\t\t<Global>false</Global>\r\n` +
      `\t\t\t<ClientManagedApplication>false</ClientManagedApplication>\r\n` +
      `\t\t\t<Server>true</Server>\r\n` +
      `\t\t\t<ExternalConnection>false</ExternalConnection>\r\n` +
      `\t\t\t<ClientOrdinaryApplication>false</ClientOrdinaryApplication>\r\n` +
      `\t\t\t<ServerCall>false</ServerCall>\r\n` +
      `\t\t\t<Privileged>false</Privileged>\r\n` +
      `\t\t\t<ReturnValuesReuse>DontUse</ReturnValuesReuse>\r\n`;
    childObjects = '';
  } else if (spec.category === 'InformationRegisters') {
    extraProps =
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<EditType>InDialog</EditType>\r\n` +
      `\t\t\t<DefaultRecordForm/>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<InformationRegisterPeriodicity>Nonperiodical</InformationRegisterPeriodicity>\r\n` +
      `\t\t\t<WriteMode>Independent</WriteMode>\r\n` +
      `\t\t\t<MainFilterOnPeriod>false</MainFilterOnPeriod>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n` +
      `\t\t\t<FullTextSearch>DontUse</FullTextSearch>\r\n` +
      `\t\t\t<RecordPresentation/>\r\n` +
      `\t\t\t<ExtendedRecordPresentation/>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<DataHistory>DontUse</DataHistory>\r\n`;
  } else if (spec.category === 'AccumulationRegisters') {
    extraProps =
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<RegisterType>Balance</RegisterType>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n` +
      `\t\t\t<FullTextSearch>DontUse</FullTextSearch>\r\n` +
      `\t\t\t<EnableTotalsSplitting>true</EnableTotalsSplitting>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n`;
  } else if (spec.category === 'Enums') {
    extraProps =
      `\t\t\t<UseStandardCommands>false</UseStandardCommands>\r\n` +
      `\t\t\t<QuickChoice>true</QuickChoice>\r\n` +
      `\t\t\t<ChoiceMode>BothWays</ChoiceMode>\r\n` +
      `\t\t\t<DefaultListForm/>\r\n` +
      `\t\t\t<DefaultChoiceForm/>\r\n` +
      `\t\t\t<ListPresentation/>\r\n` +
      `\t\t\t<ExtendedListPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<ChoiceHistoryOnInput>Auto</ChoiceHistoryOnInput>\r\n`;
  } else if (spec.category === 'Constants') {
    extraProps =
      `\t\t\t<Type>\r\n` +
      `\t\t\t\t<v8:Type>xs:string</v8:Type>\r\n` +
      `\t\t\t\t<v8:StringQualifiers>\r\n` +
      `\t\t\t\t\t<v8:Length>50</v8:Length>\r\n` +
      `\t\t\t\t\t<v8:AllowedLength>Variable</v8:AllowedLength>\r\n` +
      `\t\t\t\t</v8:StringQualifiers>\r\n` +
      `\t\t\t</Type>\r\n` +
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<DefaultForm/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t\t<DataLockControlMode>Managed</DataLockControlMode>\r\n`;
    childObjects = '';
  } else if (spec.category === 'DataProcessors' || spec.category === 'Reports') {
    extraProps =
      `\t\t\t<UseStandardCommands>true</UseStandardCommands>\r\n` +
      `\t\t\t<DefaultForm/>\r\n` +
      `\t\t\t<AuxiliaryForm/>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<ExtendedPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n`;
  }

  return (
    `${MD_XML_HEADER}\r\n` +
    `<MetaDataObject ${MD_ROOT_ATTRS}>\r\n` +
    `\t<${spec.xmlTag} uuid="${uuid}">\r\n` +
    internalInfo +
    `\t\t<Properties>\r\n` +
    `\t\t\t<Name>${escXml(name)}</Name>\r\n` +
    `${ruXmlTag('Synonym', synonym)}\r\n` +
    `\t\t\t<Comment/>\r\n` +
    extraProps +
    `\t\t</Properties>\r\n` +
    (childObjects ? `${childObjects}\r\n` : '') +
    `\t</${spec.xmlTag}>\r\n` +
    `</MetaDataObject>\r\n`
  );
}

async function updateConfigurationChildObjects(
  sourceSetAbsPath: string,
  xmlTag: string,
  action: { type: 'add'; name: string } | { type: 'rename'; oldName: string; newName: string } | { type: 'remove'; name: string }
): Promise<void> {
  const cfgPath = path.join(sourceSetAbsPath, 'Configuration.xml');
  if (!fs.existsSync(cfgPath)) return;
  const raw = await fsp.readFile(cfgPath, 'utf8');
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const ast = parser.parse(raw) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) return;
  const cfgNode = chOf(mdo, 'MetaDataObject').find((n) => tagOf(n) === 'Configuration');
  if (!cfgNode) return;
  let coNode = findCh(chOf(cfgNode, 'Configuration'), 'ChildObjects');
  if (!coNode) {
    coNode = { ChildObjects: [] };
    chOf(cfgNode, 'Configuration').push(coNode);
  }
  const items = chOf(coNode, 'ChildObjects');

  if (action.type === 'add') {
    const exists = items.some((c) => tagOf(c) === xmlTag && chOf(c, xmlTag)[0]?.['#text'] === action.name);
    if (!exists) {
      // Insert right after the last item of the same xmlTag if present, else append
      let insertIdx = items.length;
      for (let i = items.length - 1; i >= 0; i--) {
        if (tagOf(items[i]) === xmlTag) {
          insertIdx = i + 1;
          break;
        }
      }
      items.splice(insertIdx, 0, { [xmlTag]: [{ '#text': action.name }] });
    }
  } else if (action.type === 'rename') {
    for (const c of items) {
      if (tagOf(c) === xmlTag && chOf(c, xmlTag)[0]?.['#text'] === action.oldName) {
        c[xmlTag] = [{ '#text': action.newName }];
      }
    }
  } else if (action.type === 'remove') {
    for (let i = items.length - 1; i >= 0; i--) {
      if (tagOf(items[i]) === xmlTag && chOf(items[i], xmlTag)[0]?.['#text'] === action.name) {
        items.splice(i, 1);
      }
    }
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(cfgPath, out, 'utf8');
}

function parseAttrFromParsedObj(
  node: Record<string, unknown>,
  objectXmlPath: string,
  isLocked: boolean,
  tabularSectionName?: string
): MetadataAttributeProps {
  const props = (node.Properties ?? {}) as Record<string, unknown>;
  const typeObj = (props.Type ?? {}) as Record<string, unknown>;
  const rawTypes = asArray(typeObj['v8:Type']).map((t) =>
    typeof t === 'string' ? t : String((t as Record<string, unknown>)['#text'] ?? '')
  ).filter(Boolean);
  const strQ = (typeObj['v8:StringQualifiers'] ?? {}) as Record<string, unknown>;
  const numQ = (typeObj['v8:NumberQualifiers'] ?? {}) as Record<string, unknown>;
  const dateQ = (typeObj['v8:DateQualifiers'] ?? {}) as Record<string, unknown>;

  const strLen = strQ['v8:Length'] !== undefined ? String(strQ['v8:Length']) : undefined;
  const allowedLen = strQ['v8:AllowedLength'] ? String(strQ['v8:AllowedLength']) as 'Variable' | 'Fixed' : 'Variable';
  const numDigits = numQ['v8:Digits'] !== undefined ? String(numQ['v8:Digits']) : undefined;
  const numFrac = numQ['v8:FractionDigits'] !== undefined ? String(numQ['v8:FractionDigits']) : undefined;
  const numSign = numQ['v8:AllowedSign'] ? String(numQ['v8:AllowedSign']) : 'Any';
  const dateFractions = dateQ['v8:DateFractions'] ? String(dateQ['v8:DateFractions']) as 'Date' | 'Time' | 'DateTime' : 'DateTime';

  const typeText = format1CType(rawTypes, strLen, numDigits, numFrac);

  return {
    objectXmlPath,
    tabularSectionName,
    uuid: String(node['@_uuid'] ?? ''),
    name: String(props.Name ?? ''),
    synonym: getRuText(props.Synonym),
    comment: String(props.Comment ?? ''),
    objectBelonging: String(props.ObjectBelonging ?? ''),
    extendedConfigurationObject: String(props.ExtendedConfigurationObject ?? ''),
    typeText,
    rawTypes,
    stringLength: strLen ?? '10',
    allowedLength: allowedLen,
    unlimitedLength: strLen === '0',
    numberDigits: numDigits ?? '10',
    numberFraction: numFrac ?? '0',
    numberNonNegative: numSign === 'Nonnegative',
    dateFractions,
    use: String(props.Use ?? 'ForItem'),
    fullTextSearch: String(props.FullTextSearch ?? 'Use'),
    mask: String(props.Mask ?? ''),
    extendedEdit: String(props.ExtendedEdit ?? 'false') === 'true',
    toolTip: getRuText(props.ToolTip),
    format: getRuText(props.Format) || String(typeof props.Format === 'string' ? props.Format : ''),
    editFormat: getRuText(props.EditFormat) || String(typeof props.EditFormat === 'string' ? props.EditFormat : ''),
    multiLine: String(props.MultiLine ?? 'false') === 'true',
    passwordMode: String(props.PasswordMode ?? 'false') === 'true',
    fillChecking: String(props.FillChecking ?? 'DontCheck'),
    indexing: String(props.Indexing ?? 'DontIndex'),
    isLocked,
  };
}

async function scanSubsystemsForObject(
  sourceSetAbsPath: string,
  mdRef: string
): Promise<MetadataSubsystemEntry[]> {
  const subsDir = path.join(sourceSetAbsPath, 'Subsystems');
  if (!fs.existsSync(subsDir)) return [];
  const entries = await fsp.readdir(subsDir, { withFileTypes: true });
  const parser = makeObjectParser();
  const result: MetadataSubsystemEntry[] = [];

  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.xml')) continue;
    const xmlPath = path.join(subsDir, ent.name);
    try {
      const raw = await fsp.readFile(xmlPath, 'utf8');
      const parsed = parser.parse(raw) as Record<string, unknown>;
      const mdo = (parsed.MetaDataObject ?? {}) as Record<string, unknown>;
      const sub = (mdo.Subsystem ?? {}) as Record<string, unknown>;
      const props = (sub.Properties ?? {}) as Record<string, unknown>;
      const name = String(props.Name ?? path.basename(ent.name, '.xml'));
      const synonym = getRuText(props.Synonym) || name;
      const content = (props.Content ?? {}) as Record<string, unknown>;
      const items = asArray(content['xr:Item']).map((it) =>
        typeof it === 'string' ? it : String((it as Record<string, unknown>)['#text'] ?? '')
      );
      result.push({
        name,
        synonym,
        xmlPath,
        included: items.includes(mdRef),
      });
    } catch {
      // skip malformed subsystem xml
    }
  }

  return result.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

async function updateSubsystemMembership(
  subXmlPath: string,
  mdRef: string,
  include: boolean
): Promise<void> {
  if (!fs.existsSync(subXmlPath)) return;
  const raw = await fsp.readFile(subXmlPath, 'utf8');
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const ast = parser.parse(raw) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) return;
  const sub = chOf(mdo, 'MetaDataObject').find((n) => tagOf(n) === 'Subsystem');
  if (!sub) return;
  const props = findCh(chOf(sub, 'Subsystem'), 'Properties');
  if (!props) return;
  const propsCh = chOf(props, 'Properties');
  let content = findCh(propsCh, 'Content');
  if (!content) {
    content = { Content: [] };
    propsCh.push(content);
  }
  const items = chOf(content, 'Content');
  const idx = items.findIndex((c) => tagOf(c) === 'xr:Item' && chOf(c, 'xr:Item')[0]?.['#text'] === mdRef);
  if (include && idx === -1) {
    items.push({
      'xr:Item': [{ '#text': mdRef }],
      ':@': { '@_xsi:type': 'xr:MDObjectRef' },
    });
  } else if (!include && idx !== -1) {
    items.splice(idx, 1);
  } else {
    return;
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(subXmlPath, out, 'utf8');
}

export async function createMetadataObject(
  sourceSet: SourceSetInfo,
  category: MetadataCategoryKey,
  customName?: string
): Promise<{ obj: IndexedObject; model: MetadataObjectModel }> {
  const spec = CATEGORY_SPECS[category];
  if (!spec) {
    throw new Error(`Создание объектов для категории «${category}» пока не поддерживается.`);
  }

  const catDir = path.join(sourceSet.absPath, category);
  await fsp.mkdir(catDir, { recursive: true });

  let name = (customName ?? '').trim();
  if (!name) {
    const prefix = sourceSet.type === 'EXTENSION' ? await readExtensionPrefix(sourceSet.absPath) : '';
    let idx = 1;
    while (fs.existsSync(path.join(catDir, `${prefix}${spec.defaultBaseName}${idx}.xml`))) {
      idx += 1;
    }
    name = `${prefix}${spec.defaultBaseName}${idx}`;
  }

  if (!/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(name)) {
    throw new Error(`Недопустимое имя объекта «${name}». Используйте только буквы, цифры и подчёркивание.`);
  }

  const xmlPath = path.join(catDir, `${name}.xml`);
  if (fs.existsSync(xmlPath)) {
    throw new Error(`Объект «${name}» уже существует.`);
  }

  const synonym = humanizeSynonym(name);
  const xmlContent = buildNewObjectXml(spec, name, synonym);
  await fsp.writeFile(xmlPath, xmlContent, 'utf8');

  const dirPath = path.join(catDir, name);
  if (category === 'CommonModules') {
    const extDir = path.join(dirPath, 'Ext');
    await fsp.mkdir(extDir, { recursive: true });
    const bslPath = path.join(extDir, 'Module.bsl');
    const bslStub =
      `#Область ПрограммныйИнтерфейс\r\n\r\n#КонецОбласти\r\n\r\n` +
      `#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`;
    await fsp.writeFile(bslPath, UTF8_BOM + bslStub, 'utf8');
  }

  await updateConfigurationChildObjects(sourceSet.absPath, spec.xmlTag, { type: 'add', name });

  const obj: IndexedObject = {
    id: `${sourceSet.name}::${category}::${name}`,
    sourceSetName: sourceSet.name,
    category,
    categoryLabel: spec.ruPlural,
    name,
    synonym,
    xmlPath,
    dirPath,
    isLocked: sourceSet.isSupportLocked,
  };

  const model = await loadMetadataObjectModel(obj, sourceSet);
  return { obj, model };
}

export async function loadMetadataObjectModel(
  obj: IndexedObject,
  sourceSet: SourceSetInfo
): Promise<MetadataObjectModel> {
  const spec = CATEGORY_SPECS[obj.category];
  const raw = await fsp.readFile(obj.xmlPath, 'utf8');
  const parser = makeObjectParser();
  const parsed = parser.parse(raw) as Record<string, unknown>;
  const mdo = (parsed.MetaDataObject ?? {}) as Record<string, unknown>;
  const xmlTag =
    spec?.xmlTag ??
    Object.keys(mdo).find((k) => !k.startsWith('@_') && k !== 'InternalInfo') ??
    'Catalog';
  const node = (mdo[xmlTag] ?? {}) as Record<string, unknown>;
  const props = (node.Properties ?? {}) as Record<string, unknown>;
  const co = (node.ChildObjects ?? {}) as Record<string, unknown>;

  const name = String(props.Name ?? obj.name);
  const attributes = asArray(co.Attribute).map((a) =>
    parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked)
  );
  const dimensions = asArray(co.Dimension).map((a) =>
    parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked)
  );
  const resources = asArray(co.Resource).map((a) =>
    parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked)
  );

  const tabularSections: MetadataTabularSectionProps[] = asArray(co.TabularSection).map((ts) => {
    const tso = ts as Record<string, unknown>;
    const tsProps = (tso.Properties ?? {}) as Record<string, unknown>;
    const tsCo = (tso.ChildObjects ?? {}) as Record<string, unknown>;
    const tsName = String(tsProps.Name ?? '');
    return {
      objectXmlPath: obj.xmlPath,
      uuid: String(tso['@_uuid'] ?? ''),
      name: tsName,
      synonym: getRuText(tsProps.Synonym),
      comment: String(tsProps.Comment ?? ''),
      toolTip: getRuText(tsProps.ToolTip),
      fillChecking: String(tsProps.FillChecking ?? 'DontCheck'),
      use: String(tsProps.Use ?? 'ForItem'),
      isLocked: obj.isLocked,
      attributes: asArray(tsCo.Attribute).map((a) =>
        parseAttrFromParsedObj(a as Record<string, unknown>, obj.xmlPath, obj.isLocked, tsName)
      ),
    };
  });

  const enumValues = asArray(co.EnumValue).map((ev) => {
    const evo = ev as Record<string, unknown>;
    const ep = (evo.Properties ?? {}) as Record<string, unknown>;
    return {
      uuid: String(evo['@_uuid'] ?? ''),
      name: String(ep.Name ?? ''),
      synonym: getRuText(ep.Synonym),
      comment: String(ep.Comment ?? ''),
    };
  });

  const formNames = asArray(co.Form).map((f) =>
    typeof f === 'string' ? f : String((f as Record<string, unknown>)['#text'] ?? '')
  ).filter(Boolean);

  const forms = formNames.map((fn) => ({
    name: fn,
    synonym: fn,
    formXmlPath: path.join(obj.dirPath, 'Forms', fn, 'Ext', 'Form.xml'),
    modulePath: path.join(obj.dirPath, 'Forms', fn, 'Ext', 'Form', 'Module.bsl'),
  }));

  const modules = (spec?.modules ?? []).map((m) => {
    const fp = path.join(obj.dirPath, 'Ext', m.fileName);
    return {
      label: m.label,
      kind: m.kind,
      filePath: fp,
      exists: fs.existsSync(fp),
    };
  });

  const mdRef = `${xmlTag}.${name}`;
  const subsystems = await scanSubsystemsForObject(sourceSet.absPath, mdRef);

  return {
    sourceSetAbsPath: sourceSet.absPath,
    sourceSetName: sourceSet.name,
    isExtension: sourceSet.type === 'EXTENSION',
    category: obj.category,
    xmlTag,
    xmlPath: obj.xmlPath,
    dirPath: obj.dirPath,
    uuid: String(node['@_uuid'] ?? ''),
    name,
    synonym: getRuText(props.Synonym),
    comment: String(props.Comment ?? ''),
    objectPresentation: getRuText(props.ObjectPresentation) || getRuText(props.RecordPresentation),
    extendedObjectPresentation:
      getRuText(props.ExtendedObjectPresentation) || getRuText(props.ExtendedRecordPresentation),
    listPresentation: getRuText(props.ListPresentation),
    extendedListPresentation: getRuText(props.ExtendedListPresentation),
    explanation: getRuText(props.Explanation),
    hierarchical: String(props.Hierarchical ?? 'false') === 'true',
    hierarchyType:
      (String(props.HierarchyType ?? 'HierarchyFoldersAndItems') as
        | 'HierarchyFoldersAndItems'
        | 'HierarchyOfItems'),
    codeLength: props.CodeLength !== undefined ? Number(props.CodeLength) : 9,
    descriptionLength: props.DescriptionLength !== undefined ? Number(props.DescriptionLength) : 25,
    codeType: (String(props.CodeType ?? 'String') as 'String' | 'Number'),
    numberLength: props.NumberLength !== undefined ? Number(props.NumberLength) : 9,
    numberType: (String(props.NumberType ?? 'String') as 'String' | 'Number'),
    numberPeriodicity: (String(props.NumberPeriodicity ?? 'Nonperiodical') as MetadataObjectModel['numberPeriodicity']),
    posting: (String(props.Posting ?? 'Allow') as 'Allow' | 'Deny'),
    periodicity: (String(props.InformationRegisterPeriodicity ?? 'Nonperiodical') as MetadataObjectModel['periodicity']),
    writeMode: (String(props.WriteMode ?? 'Independent') as 'Independent' | 'RecorderSubordinate'),
    registerType: (String(props.RegisterType ?? 'Balance') as 'Balance' | 'Turnovers'),
    global: String(props.Global ?? 'false') === 'true',
    clientManagedApplication: String(props.ClientManagedApplication ?? 'false') === 'true',
    server: String(props.Server ?? 'true') === 'true',
    serverCall: String(props.ServerCall ?? 'false') === 'true',
    privileged: String(props.Privileged ?? 'false') === 'true',
    externalConnection: String(props.ExternalConnection ?? 'false') === 'true',
    clientOrdinaryApplication: String(props.ClientOrdinaryApplication ?? 'false') === 'true',
    subsystems,
    attributes,
    dimensions,
    resources,
    tabularSections,
    enumValues,
    forms,
    modules,
    isLocked: obj.isLocked,
  };
}

export async function saveMetadataObjectModel(
  model: MetadataObjectModel
): Promise<{ renamed: boolean; newXmlPath: string; newDirPath: string }> {
  const newName = model.name.trim();
  if (!/^[А-Яа-яЁёA-Za-z_][А-Яа-яЁёA-Za-z0-9_]*$/.test(newName)) {
    throw new Error(`Недопустимое имя объекта «${newName}».`);
  }

  const raw = await fsp.readFile(model.xmlPath, 'utf8');
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const ast = parser.parse(raw) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) throw new Error('Некорректный XML объекта метаданных');
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => tagOf(n) === model.xmlTag);
  if (!objNode) throw new Error(`Не найден узел ${model.xmlTag}`);
  const objCh = chOf(objNode, model.xmlTag);
  const propsNode = findCh(objCh, 'Properties');
  if (!propsNode) throw new Error('Не найден узел Properties');
  const propsCh = chOf(propsNode, 'Properties');

  const oldNameNode = findCh(propsCh, 'Name');
  const oldName = oldNameNode ? String(chOf(oldNameNode, 'Name')[0]?.['#text'] ?? '') : path.basename(model.xmlPath, '.xml');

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
    const nodeVal: OrdNode[] = val
      ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }]
      : [];
    if (existing) existing[tag] = nodeVal;
    else if (val) propsCh.push({ [tag]: nodeVal });
  };

  setSimple('Name', newName);
  setRu('Synonym', model.synonym);
  setSimple('Comment', model.comment);
  if (model.category === 'InformationRegisters') {
    setRu('RecordPresentation', model.objectPresentation);
    setRu('ExtendedRecordPresentation', model.extendedObjectPresentation);
  } else if (model.category !== 'CommonModules' && model.category !== 'Constants') {
    setRu('ObjectPresentation', model.objectPresentation);
    setRu('ExtendedObjectPresentation', model.extendedObjectPresentation);
  }
  if (model.category !== 'CommonModules' && model.category !== 'Constants') {
    setRu('ListPresentation', model.listPresentation);
    setRu('ExtendedListPresentation', model.extendedListPresentation);
  }
  if (model.category !== 'CommonModules') {
    setRu('Explanation', model.explanation);
  }

  if (model.category === 'Catalogs') {
    setSimple('Hierarchical', String(Boolean(model.hierarchical)));
    setSimple('HierarchyType', model.hierarchyType || 'HierarchyFoldersAndItems');
    setSimple('CodeLength', String(model.codeLength ?? 9));
    setSimple('DescriptionLength', String(model.descriptionLength ?? 25));
    setSimple('CodeType', model.codeType || 'String');
  } else if (model.category === 'Documents') {
    setSimple('NumberLength', String(model.numberLength ?? 9));
    setSimple('NumberType', model.numberType || 'String');
    setSimple('NumberPeriodicity', model.numberPeriodicity || 'Nonperiodical');
    setSimple('Posting', model.posting || 'Allow');
  } else if (model.category === 'InformationRegisters') {
    setSimple('InformationRegisterPeriodicity', model.periodicity || 'Nonperiodical');
    setSimple('WriteMode', model.writeMode || 'Independent');
  } else if (model.category === 'AccumulationRegisters') {
    setSimple('RegisterType', model.registerType || 'Balance');
  } else if (model.category === 'CommonModules') {
    setSimple('Global', String(Boolean(model.global)));
    setSimple('ClientManagedApplication', String(Boolean(model.clientManagedApplication)));
    setSimple('Server', String(Boolean(model.server)));
    setSimple('ServerCall', String(Boolean(model.serverCall)));
    setSimple('Privileged', String(Boolean(model.privileged)));
    setSimple('ExternalConnection', String(Boolean(model.externalConnection)));
    setSimple('ClientOrdinaryApplication', String(Boolean(model.clientOrdinaryApplication)));
  }

  // Update GeneratedType names inside InternalInfo if renamed
  const renamed = oldName !== newName;
  if (renamed) {
    const infoNode = findCh(objCh, 'InternalInfo');
    if (infoNode) {
      for (const gt of chOf(infoNode, 'InternalInfo')) {
        const cur = gt[':@']?.['@_name'];
        if (cur && cur.endsWith(`.${oldName}`)) {
          gt[':@']!['@_name'] = cur.slice(0, -oldName.length) + newName;
        }
      }
    }
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;

  let newXmlPath = model.xmlPath;
  let newDirPath = model.dirPath;

  if (renamed) {
    const catDir = path.dirname(model.xmlPath);
    newXmlPath = path.join(catDir, `${newName}.xml`);
    newDirPath = path.join(catDir, newName);
    if (fs.existsSync(newXmlPath)) {
      throw new Error(`Объект «${newName}» уже существует.`);
    }
    await fsp.writeFile(newXmlPath, out, 'utf8');
    await fsp.unlink(model.xmlPath);
    if (fs.existsSync(model.dirPath)) {
      await fsp.rename(model.dirPath, newDirPath);
    }
    await updateConfigurationChildObjects(model.sourceSetAbsPath, model.xmlTag, {
      type: 'rename',
      oldName,
      newName,
    });
    // Also clean up old subsystem refs if renamed
    const oldRef = `${model.xmlTag}.${oldName}`;
    for (const sub of model.subsystems) {
      await updateSubsystemMembership(sub.xmlPath, oldRef, false);
    }
  } else {
    await fsp.writeFile(model.xmlPath, out, 'utf8');
  }

  const mdRef = `${model.xmlTag}.${newName}`;
  for (const sub of model.subsystems) {
    await updateSubsystemMembership(sub.xmlPath, mdRef, sub.included);
  }

  return { renamed, newXmlPath, newDirPath };
}

function buildTypeAst(attr: MetadataAttributeProps): OrdNode[] {
  const types = attr.rawTypes && attr.rawTypes.length > 0 ? attr.rawTypes : ['xs:string'];
  const children: OrdNode[] = types.map((t) => ({ 'v8:Type': [{ '#text': t }] }));

  if (types.includes('xs:string')) {
    const len = attr.unlimitedLength ? '0' : String(Number(attr.stringLength ?? 10) || 10);
    children.push({
      'v8:StringQualifiers': [
        { 'v8:Length': [{ '#text': len }] },
        { 'v8:AllowedLength': [{ '#text': attr.allowedLength || 'Variable' }] },
      ],
    });
  }
  if (types.includes('xs:decimal')) {
    const digits = String(Math.max(1, Math.min(38, Number(attr.numberDigits ?? 10) || 10)));
    const frac = String(Math.max(0, Math.min(10, Number(attr.numberFraction ?? 0) || 0)));
    children.push({
      'v8:NumberQualifiers': [
        { 'v8:Digits': [{ '#text': digits }] },
        { 'v8:FractionDigits': [{ '#text': frac }] },
        { 'v8:AllowedSign': [{ '#text': attr.numberNonNegative ? 'Nonnegative' : 'Any' }] },
      ],
    });
  }
  if (types.includes('xs:dateTime')) {
    children.push({
      'v8:DateQualifiers': [
        { 'v8:DateFractions': [{ '#text': attr.dateFractions || 'DateTime' }] },
      ],
    });
  }
  return children;
}

export async function saveMetadataAttributePropsFull(attr: MetadataAttributeProps): Promise<void> {
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();

  const rawXml = await fsp.readFile(attr.objectXmlPath, 'utf8');
  const ast = parser.parse(rawXml) as OrdNode[];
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
    const nodeVal: OrdNode[] = val
      ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }]
      : [];
    if (existing) existing[tag] = nodeVal;
    else if (val) propsCh.push({ [tag]: nodeVal });
  };

  setSimple('Name', attr.name.trim());
  setRu('Synonym', attr.synonym);
  setSimple('Comment', attr.comment);

  // Update Type block
  const typeNode = findCh(propsCh, 'Type');
  const newTypeCh = buildTypeAst(attr);
  if (typeNode) typeNode.Type = newTypeCh;
  else propsCh.push({ Type: newTypeCh });

  setRu('ToolTip', attr.toolTip);
  if (attr.format) setSimple('Format', attr.format);
  if (attr.editFormat) setSimple('EditFormat', attr.editFormat);
  if (attr.mask !== undefined) setSimple('Mask', attr.mask);
  setSimple('MultiLine', String(Boolean(attr.multiLine)));
  setSimple('ExtendedEdit', String(Boolean(attr.extendedEdit)));
  setSimple('PasswordMode', String(Boolean(attr.passwordMode)));
  setSimple('FillChecking', attr.fillChecking || 'DontCheck');
  setSimple('Indexing', attr.indexing || 'DontIndex');
  if (attr.fullTextSearch) setSimple('FullTextSearch', attr.fullTextSearch);
  if (attr.use && !attr.tabularSectionName) setSimple('Use', attr.use);

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(attr.objectXmlPath, out, 'utf8');
}

export async function saveMetadataTabularSectionProps(ts: MetadataTabularSectionProps): Promise<void> {
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();

  const rawXml = await fsp.readFile(ts.objectXmlPath, 'utf8');
  const ast = parser.parse(rawXml) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) throw new Error('Некорректный XML объекта метаданных');
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== 'InternalInfo';
  });
  if (!objNode) throw new Error('Не найден узел объекта');
  const childObjects = findCh(chOf(objNode), 'ChildObjects');
  if (!childObjects) throw new Error('Не найден ChildObjects');

  const tsNode = chOf(childObjects, 'ChildObjects').find(
    (c) => tagOf(c) === 'TabularSection' && c[':@']?.['@_uuid'] === ts.uuid
  );
  if (!tsNode) throw new Error(`Не найдена табличная часть ${ts.name}`);
  const propsNode = findCh(chOf(tsNode, 'TabularSection'), 'Properties');
  if (!propsNode) throw new Error('Не найден Properties');
  const propsCh = chOf(propsNode, 'Properties');

  const setSimple = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    if (existing) existing[tag] = val ? [{ '#text': val }] : [];
    else if (val) propsCh.push({ [tag]: [{ '#text': val }] });
  };
  const setRu = (tag: string, val: string) => {
    const existing = findCh(propsCh, tag);
    const nodeVal: OrdNode[] = val
      ? [{ 'v8:item': [{ 'v8:lang': [{ '#text': 'ru' }] }, { 'v8:content': [{ '#text': val }] }] }]
      : [];
    if (existing) existing[tag] = nodeVal;
    else if (val) propsCh.push({ [tag]: nodeVal });
  };

  setSimple('Name', ts.name.trim());
  setRu('Synonym', ts.synonym);
  setSimple('Comment', ts.comment);
  setRu('ToolTip', ts.toolTip);
  setSimple('FillChecking', ts.fillChecking || 'DontCheck');
  if (ts.use) setSimple('Use', ts.use);

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(ts.objectXmlPath, out, 'utf8');
}

export async function addMetadataChild(
  objectXmlPath: string,
  kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue' | 'Form' | 'Module',
  options?: { tabularSectionName?: string; name?: string; moduleKind?: string }
): Promise<{ uuid?: string; name: string; filePath?: string; formXmlPath?: string; modulePath?: string }> {
  const objDir = path.join(path.dirname(objectXmlPath), path.basename(objectXmlPath, '.xml'));

  if (kind === 'Module') {
    const moduleKind = options?.moduleKind || 'ObjectModule';
    const fileName = `${moduleKind}.bsl`;
    const extDir = path.join(objDir, 'Ext');
    await fsp.mkdir(extDir, { recursive: true });
    const fp = path.join(extDir, fileName);
    if (!fs.existsSync(fp)) {
      const stub =
        moduleKind === 'ManagerModule' || moduleKind === 'Module'
          ? `#Область ПрограммныйИнтерфейс\r\n\r\n#КонецОбласти\r\n\r\n#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`
          : `#Область ОбработчикиСобытий\r\n\r\n#КонецОбласти\r\n\r\n#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`;
      await fsp.writeFile(fp, UTF8_BOM + stub, 'utf8');
    }
    return { name: moduleKind, filePath: fp };
  }

  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const rawXml = await fsp.readFile(objectXmlPath, 'utf8');
  const ast = parser.parse(rawXml) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) throw new Error('Некорректный XML объекта метаданных');
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== 'InternalInfo';
  });
  if (!objNode) throw new Error('Не найден узел объекта');
  const objTag = tagOf(objNode)!;
  const objCh = chOf(objNode, objTag);
  const objProps = findCh(objCh, 'Properties');
  const objNameNode = objProps ? findCh(chOf(objProps, 'Properties'), 'Name') : undefined;
  const objName = objNameNode ? String(chOf(objNameNode, 'Name')[0]?.['#text'] ?? '') : path.basename(objectXmlPath, '.xml');

  let coNode = findCh(objCh, 'ChildObjects');
  if (!coNode) {
    coNode = { ChildObjects: [] };
    objCh.push(coNode);
  }
  let container = chOf(coNode, 'ChildObjects');

  if (options?.tabularSectionName && kind === 'Attribute') {
    const tsNode = container.find((c) => {
      if (tagOf(c) !== 'TabularSection') return false;
      const p = findCh(chOf(c, 'TabularSection'), 'Properties');
      const n = p ? findCh(chOf(p, 'Properties'), 'Name') : undefined;
      return n && chOf(n, 'Name')[0]?.['#text'] === options.tabularSectionName;
    });
    if (!tsNode) throw new Error(`Табличная часть «${options.tabularSectionName}» не найдена`);
    const tsCh = chOf(tsNode, 'TabularSection');
    let tsCo = findCh(tsCh, 'ChildObjects');
    if (!tsCo) {
      tsCo = { ChildObjects: [] };
      tsCh.push(tsCo);
    }
    container = chOf(tsCo, 'ChildObjects');
  }

  const existingNames = new Set<string>();
  for (const c of container) {
    const t = tagOf(c);
    if (t === 'Form') {
      const fn = chOf(c, 'Form')[0]?.['#text'];
      if (fn) existingNames.add(fn);
    } else if (t === kind) {
      const p = findCh(chOf(c, t), 'Properties');
      const n = p ? findCh(chOf(p, 'Properties'), 'Name') : undefined;
      const val = n ? chOf(n, 'Name')[0]?.['#text'] : undefined;
      if (val) existingNames.add(val);
    }
  }

  const baseNames: Record<string, string> = {
    Attribute: 'Реквизит',
    Dimension: 'Измерение',
    Resource: 'Ресурс',
    TabularSection: 'ТабличнаяЧасть',
    EnumValue: 'ЗначениеПеречисления',
    Form: objTag === 'Catalog' ? 'ФормаЭлемента' : objTag === 'Document' ? 'ФормаДокумента' : 'Форма',
  };
  let name = (options?.name ?? '').trim();
  if (!name) {
    const base = baseNames[kind] || 'Элемент';
    if (kind === 'Form' && !existingNames.has(base)) {
      name = base;
    } else {
      let idx = 1;
      while (existingNames.has(`${base}${idx}`)) idx += 1;
      name = `${base}${idx}`;
    }
  }

  const uuid = crypto.randomUUID();

  if (kind === 'Form') {
    container.push({ Form: [{ '#text': name }] });
    let out = builder.build(ast);
    if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
    await fsp.writeFile(objectXmlPath, out, 'utf8');

    const formsDir = path.join(objDir, 'Forms');
    const formDir = path.join(formsDir, name);
    const formExtDir = path.join(formDir, 'Ext');
    const formModDir = path.join(formExtDir, 'Form');
    await fsp.mkdir(formModDir, { recursive: true });

    const formMetaXml =
      `${MD_XML_HEADER}\r\n` +
      `<MetaDataObject ${MD_ROOT_ATTRS}>\r\n` +
      `\t<Form uuid="${uuid}">\r\n` +
      `\t\t<Properties>\r\n` +
      `\t\t\t<Name>${escXml(name)}</Name>\r\n` +
      `${ruXmlTag('Synonym', humanizeSynonym(name))}\r\n` +
      `\t\t\t<Comment/>\r\n` +
      `\t\t\t<FormType>Managed</FormType>\r\n` +
      `\t\t\t<IncludeHelpInContents>false</IncludeHelpInContents>\r\n` +
      `\t\t\t<UsePurposes>\r\n` +
      `\t\t\t\t<v8:Value xsi:type="app:ApplicationUsePurpose">PlatformApplication</v8:Value>\r\n` +
      `\t\t\t\t<v8:Value xsi:type="app:ApplicationUsePurpose">MobilePlatformApplication</v8:Value>\r\n` +
      `\t\t\t</UsePurposes>\r\n` +
      `\t\t\t<ExtendedPresentation/>\r\n` +
      `\t\t\t<Explanation/>\r\n` +
      `\t\t</Properties>\r\n` +
      `\t</Form>\r\n` +
      `</MetaDataObject>\r\n`;
    await fsp.writeFile(path.join(formsDir, `${name}.xml`), formMetaXml, 'utf8');

    const mainType =
      objTag === 'Catalog'
        ? `cfg:CatalogObject.${objName}`
        : objTag === 'Document'
          ? `cfg:DocumentObject.${objName}`
          : objTag === 'DataProcessor'
            ? `cfg:DataProcessorObject.${objName}`
            : objTag === 'Report'
              ? `cfg:ReportObject.${objName}`
              : 'xs:string';

    const formXmlPath = path.join(formExtDir, 'Form.xml');
    const formXml =
      `${MD_XML_HEADER}\r\n` +
      `<Form xmlns="http://v8.1c.ru/8.3/xcf/logform" xmlns:app="http://v8.1c.ru/8.2/managed-application/core" xmlns:cfg="http://v8.1c.ru/8.1/data/enterprise/current-config" xmlns:dcscor="http://v8.1c.ru/8.1/data-composition-system/core" xmlns:dcsset="http://v8.1c.ru/8.1/data-composition-system/settings" xmlns:ent="http://v8.1c.ru/8.1/data/enterprise" xmlns:lf="http://v8.1c.ru/8.2/managed-application/logform" xmlns:style="http://v8.1c.ru/8.1/data/ui/style" xmlns:sys="http://v8.1c.ru/8.1/data/ui/fonts/system" xmlns:v8="http://v8.1c.ru/8.1/data/core" xmlns:v8ui="http://v8.1c.ru/8.1/data/ui" xmlns:web="http://v8.1c.ru/8.1/data/ui/colors/web" xmlns:win="http://v8.1c.ru/8.1/data/ui/colors/windows" xmlns:xr="http://v8.1c.ru/8.3/xcf/readable" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="2.18">\r\n` +
      `\t<AutoCommandBar name="ФормаКоманднаяПанель" id="-1"/>\r\n` +
      `\t<ChildItems/>\r\n` +
      `\t<Attributes>\r\n` +
      `\t\t<Attribute name="Объект" id="1">\r\n` +
      `\t\t\t<Type>\r\n` +
      `\t\t\t\t<v8:Type>${escXml(mainType)}</v8:Type>\r\n` +
      `\t\t\t</Type>\r\n` +
      `\t\t\t<MainAttribute>true</MainAttribute>\r\n` +
      `\t\t</Attribute>\r\n` +
      `\t</Attributes>\r\n` +
      `</Form>\r\n`;
    await fsp.writeFile(formXmlPath, formXml, 'utf8');

    const modulePath = path.join(formModDir, 'Module.bsl');
    const modStub = `#Область ОбработчикиСобытийФормы\r\n\r\n#КонецОбласти\r\n\r\n#Область СлужебныеПроцедурыИФункции\r\n\r\n#КонецОбласти\r\n`;
    await fsp.writeFile(modulePath, UTF8_BOM + modStub, 'utf8');

    return { uuid, name, formXmlPath, modulePath };
  }

  if (kind === 'TabularSection') {
    const tsNode: OrdNode = {
      TabularSection: [
        {
          InternalInfo: [
            {
              'xr:GeneratedType': [
                { 'xr:TypeId': [{ '#text': crypto.randomUUID() }] },
                { 'xr:ValueId': [{ '#text': crypto.randomUUID() }] },
              ],
              ':@': { '@_name': `${objTag}TabularSection.${objName}.${name}`, '@_category': 'TabularSection' },
            },
            {
              'xr:GeneratedType': [
                { 'xr:TypeId': [{ '#text': crypto.randomUUID() }] },
                { 'xr:ValueId': [{ '#text': crypto.randomUUID() }] },
              ],
              ':@': { '@_name': `${objTag}TabularSectionRow.${objName}.${name}`, '@_category': 'TabularSectionRow' },
            },
          ],
        },
        {
          Properties: [
            { Name: [{ '#text': name }] },
            { Synonym: [] },
            { Comment: [] },
            { ToolTip: [] },
            { FillChecking: [{ '#text': 'DontCheck' }] },
            ...(objTag === 'Catalog' ? [{ Use: [{ '#text': 'ForItem' }] }] : []),
          ],
        },
        { ChildObjects: [] },
      ],
      ':@': { '@_uuid': uuid },
    };
    container.push(tsNode);
  } else if (kind === 'EnumValue') {
    container.push({
      EnumValue: [
        {
          Properties: [
            { Name: [{ '#text': name }] },
            {
              Synonym: [
                {
                  'v8:item': [
                    { 'v8:lang': [{ '#text': 'ru' }] },
                    { 'v8:content': [{ '#text': humanizeSynonym(name) }] },
                  ],
                },
              ],
            },
            { Comment: [] },
          ],
        },
      ],
      ':@': { '@_uuid': uuid },
    });
  } else {
    // Attribute | Dimension | Resource
    const isNumDefault = kind === 'Resource';
    const typeCh: OrdNode[] = isNumDefault
      ? [
          { 'v8:Type': [{ '#text': 'xs:decimal' }] },
          {
            'v8:NumberQualifiers': [
              { 'v8:Digits': [{ '#text': '15' }] },
              { 'v8:FractionDigits': [{ '#text': '2' }] },
              { 'v8:AllowedSign': [{ '#text': 'Any' }] },
            ],
          },
        ]
      : [
          { 'v8:Type': [{ '#text': 'xs:string' }] },
          {
            'v8:StringQualifiers': [
              { 'v8:Length': [{ '#text': '10' }] },
              { 'v8:AllowedLength': [{ '#text': 'Variable' }] },
            ],
          },
        ];

    const attrProps: OrdNode[] = [
      { Name: [{ '#text': name }] },
      { Synonym: [] },
      { Comment: [] },
      { Type: typeCh },
      { PasswordMode: [{ '#text': 'false' }] },
      { Format: [] },
      { EditFormat: [] },
      { ToolTip: [] },
      { MarkNegatives: [{ '#text': 'false' }] },
      { Mask: [] },
      { MultiLine: [{ '#text': 'false' }] },
      { ExtendedEdit: [{ '#text': 'false' }] },
      { MinValue: [], ':@': { '@_xsi:nil': 'true' } },
      { MaxValue: [], ':@': { '@_xsi:nil': 'true' } },
      { FillChecking: [{ '#text': 'DontCheck' }] },
      { ChoiceFoldersAndItems: [{ '#text': 'Items' }] },
      { ChoiceParameterLinks: [] },
      { ChoiceParameters: [] },
      { QuickChoice: [{ '#text': 'Auto' }] },
      { CreateOnInput: [{ '#text': 'Auto' }] },
      { ChoiceForm: [] },
      { LinkByType: [] },
      { ChoiceHistoryOnInput: [{ '#text': 'Auto' }] },
      ...(objTag === 'Catalog' && !options?.tabularSectionName ? [{ Use: [{ '#text': 'ForItem' }] }] : []),
      { Indexing: [{ '#text': 'DontIndex' }] },
      { FullTextSearch: [{ '#text': 'Use' }] },
      { DataHistory: [{ '#text': 'Use' }] },
    ];

    container.push({
      [kind]: [{ Properties: attrProps }],
      ':@': { '@_uuid': uuid },
    });
  }

  let out = builder.build(ast);
  if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
  await fsp.writeFile(objectXmlPath, out, 'utf8');
  return { uuid, name };
}

export async function deleteMetadataChild(
  objectXmlPath: string,
  kind: 'Attribute' | 'Dimension' | 'Resource' | 'TabularSection' | 'EnumValue',
  uuid: string,
  tabularSectionName?: string
): Promise<void> {
  const parser = makeOrderedParser();
  const builder = makeOrderedBuilder();
  const rawXml = await fsp.readFile(objectXmlPath, 'utf8');
  const ast = parser.parse(rawXml) as OrdNode[];
  const mdo = ast.find((n) => tagOf(n) === 'MetaDataObject');
  if (!mdo) return;
  const objNode = chOf(mdo, 'MetaDataObject').find((n) => {
    const t = tagOf(n);
    return t && t !== 'InternalInfo';
  });
  if (!objNode) return;
  const coNode = findCh(chOf(objNode), 'ChildObjects');
  if (!coNode) return;
  let container = chOf(coNode, 'ChildObjects');

  if (tabularSectionName) {
    const tsNode = container.find((c) => {
      if (tagOf(c) !== 'TabularSection') return false;
      const p = findCh(chOf(c, 'TabularSection'), 'Properties');
      const n = p ? findCh(chOf(p, 'Properties'), 'Name') : undefined;
      return n && chOf(n, 'Name')[0]?.['#text'] === tabularSectionName;
    });
    const tsCo = tsNode ? findCh(chOf(tsNode, 'TabularSection'), 'ChildObjects') : undefined;
    if (!tsCo) return;
    container = chOf(tsCo, 'ChildObjects');
  }

  const idx = container.findIndex((c) => tagOf(c) === kind && c[':@']?.['@_uuid'] === uuid);
  if (idx !== -1) {
    container.splice(idx, 1);
    let out = builder.build(ast);
    if (!out.startsWith('<?xml')) out = `${MD_XML_HEADER}\r\n` + out;
    await fsp.writeFile(objectXmlPath, out, 'utf8');
  }
}

export async function deleteMetadataObject(
  sourceSet: SourceSetInfo,
  obj: IndexedObject
): Promise<void> {
  const spec = CATEGORY_SPECS[obj.category];
  if (fs.existsSync(obj.xmlPath)) {
    await fsp.unlink(obj.xmlPath);
  }
  if (fs.existsSync(obj.dirPath)) {
    await fsp.rm(obj.dirPath, { recursive: true, force: true });
  }
  if (spec) {
    await updateConfigurationChildObjects(sourceSet.absPath, spec.xmlTag, {
      type: 'remove',
      name: obj.name,
    });
  }
}
