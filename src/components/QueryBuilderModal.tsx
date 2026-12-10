import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Code2,
  Database,
  Edit3,
  Plus,
  Search,
  Settings2,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  CategorySummary,
  IndexedObject,
  MetadataCategoryKey,
  ObjectDetails,
} from '../types';
import {
  createEmptyBatch,
  defaultAliasForField,
  defaultAliasForSource,
  generate1CQuery,
  nextQueryUid,
  parse1CQuery,
  QueryAggregateFunc,
  QueryBatchModel,
  QueryCondition,
  QueryDocumentModel,
  QueryField,
  QueryJoin,
  QueryJoinType,
  QueryTable,
} from '../bsl/queryParser';
import { IconAttributePill, IconCategory, IconDimension, IconResource, IconTabularSection } from './MetaIcons';

export type QueryBuilderMode = 'query-only' | 'with-processing';

interface QueryBuilderModalProps {
  open: boolean;
  inline?: boolean;
  sessionKey?: string;
  mode: QueryBuilderMode;
  initialQueryText: string;
  categoriesBySet: Record<string, CategorySummary[]>;
  detailsCache: Record<string, ObjectDetails>;
  onLoadObjectDetails: (obj: IndexedObject) => Promise<ObjectDetails>;
  onDraftChange?: (queryText: string) => void;
  onClose: () => void;
  onConfirm: (queryText: string, mode: QueryBuilderMode) => void;
}

type BuilderTab =
  | 'tables'
  | 'joins'
  | 'grouping'
  | 'conditions'
  | 'extra'
  | 'aliases'
  | 'order'
  | 'totals'
  | 'batch';

const QUERY_CATEGORY_ORDER: { key: MetadataCategoryKey; ruPrefix: string; label: string }[] = [
  { key: 'ExchangePlans', ruPrefix: 'ПланОбмена', label: 'Планы обмена' },
  { key: 'Constants', ruPrefix: 'Константа', label: 'Константы' },
  { key: 'Catalogs', ruPrefix: 'Справочник', label: 'Справочники' },
  { key: 'Documents', ruPrefix: 'Документ', label: 'Документы' },
  { key: 'DocumentJournals', ruPrefix: 'ЖурналДокументов', label: 'Журналы документов' },
  { key: 'Enums', ruPrefix: 'Перечисление', label: 'Перечисления' },
  { key: 'ChartsOfCharacteristicTypes', ruPrefix: 'ПланВидовХарактеристик', label: 'Планы видов характеристик' },
  { key: 'ChartsOfAccounts', ruPrefix: 'ПланСчетов', label: 'Планы счетов' },
  { key: 'ChartsOfCalculationTypes', ruPrefix: 'ПланВидовРасчета', label: 'Планы видов расчета' },
  { key: 'InformationRegisters', ruPrefix: 'РегистрСведений', label: 'Регистры сведений' },
  { key: 'AccumulationRegisters', ruPrefix: 'РегистрНакопления', label: 'Регистры накопления' },
  { key: 'AccountingRegisters', ruPrefix: 'РегистрБухгалтерии', label: 'Регистры бухгалтерии' },
  { key: 'CalculationRegisters', ruPrefix: 'РегистрРасчета', label: 'Регистры расчета' },
  { key: 'BusinessProcesses', ruPrefix: 'БизнесПроцесс', label: 'Бизнес-процессы' },
  { key: 'Tasks', ruPrefix: 'Задача', label: 'Задачи' },
];

const RU_PREFIX_TO_CAT: Record<string, MetadataCategoryKey> = Object.fromEntries(
  QUERY_CATEGORY_ORDER.map((c) => [c.ruPrefix.toLowerCase(), c.key])
);

const VIRTUAL_TABLES: Partial<Record<MetadataCategoryKey, { name: string; label: string }[]>> = {
  InformationRegisters: [
    { name: 'СрезПоследних', label: 'СрезПоследних' },
    { name: 'СрезПервых', label: 'СрезПервых' },
  ],
  AccumulationRegisters: [
    { name: 'Остатки', label: 'Остатки' },
    { name: 'Обороты', label: 'Обороты' },
    { name: 'ОстаткиИОбороты', label: 'ОстаткиИОбороты' },
  ],
  AccountingRegisters: [
    { name: 'Остатки', label: 'Остатки' },
    { name: 'Обороты', label: 'Обороты' },
    { name: 'ОстаткиИОбороты', label: 'ОстаткиИОбороты' },
    { name: 'ДвиженияССубконто', label: 'ДвиженияССубконто' },
  ],
  CalculationRegisters: [
    { name: 'ФактическийПериодДействия', label: 'ФактическийПериодДействия' },
    { name: 'База', label: 'База' },
  ],
};

function getStandardFieldsForSource(
  category: MetadataCategoryKey | undefined,
  subKind: 'main' | 'ts' | 'virtual',
  virtualName?: string
): string[] {
  if (subKind === 'ts') return ['Ссылка', 'НомерСтроки'];
  if (!category) return [];
  if (subKind === 'virtual') {
    if (category === 'InformationRegisters') return ['Период', 'Регистратор', 'НомерСтроки', 'Активность'];
    if (category === 'AccumulationRegisters') {
      if (virtualName === 'Остатки') return [];
      if (virtualName === 'Обороты') return ['Период', 'Регистратор'];
      return ['Период', 'Регистратор'];
    }
    if (category === 'AccountingRegisters') return ['Счет', 'Период', 'Регистратор'];
    return ['Регистратор', 'НомерСтроки'];
  }
  switch (category) {
    case 'Catalogs':
      return ['Ссылка', 'ВерсияДанных', 'ПометкаУдаления', 'Предопределенный', 'Код', 'Наименование', 'Родитель', 'ЭтоГруппа', 'Владелец'];
    case 'Documents':
      return ['Ссылка', 'ВерсияДанных', 'ПометкаУдаления', 'Номер', 'Дата', 'Проведен'];
    case 'DocumentJournals':
      return ['Ссылка', 'ПометкаУдаления', 'Номер', 'Дата', 'Проведен', 'Тип'];
    case 'Enums':
      return ['Ссылка', 'Порядок'];
    case 'Constants':
      return ['Значение'];
    case 'InformationRegisters':
      return ['Период', 'Регистратор', 'НомерСтроки', 'Активность'];
    case 'AccumulationRegisters':
      return ['Период', 'Регистратор', 'НомерСтроки', 'Активность', 'ВидДвижения'];
    case 'AccountingRegisters':
      return ['Период', 'Регистратор', 'НомерСтроки', 'Активность', 'СчетДт', 'СчетКт'];
    case 'CalculationRegisters':
      return ['ПериодРегистрации', 'ПериодДействия', 'Регистратор', 'НомерСтроки', 'Активность', 'ВидРасчета'];
    case 'ChartsOfCharacteristicTypes':
      return ['Ссылка', 'ВерсияДанных', 'ПометкаУдаления', 'Предопределенный', 'Код', 'Наименование', 'ТипЗначения'];
    case 'ChartsOfAccounts':
      return ['Ссылка', 'ВерсияДанных', 'ПометкаУдаления', 'Предопределенный', 'Код', 'Наименование', 'Вид', 'Забалансовый'];
    case 'ChartsOfCalculationTypes':
      return ['Ссылка', 'ВерсияДанных', 'ПометкаУдаления', 'Предопределенный', 'Код', 'Наименование'];
    case 'ExchangePlans':
      return ['Ссылка', 'ВерсияДанных', 'ПометкаУдаления', 'Код', 'Наименование', 'ЭтотУзел'];
    case 'BusinessProcesses':
      return ['Ссылка', 'ВерсияДанных', 'ПометкаУдаления', 'Номер', 'Дата', 'Стартован', 'Завершен'];
    case 'Tasks':
      return ['Ссылка', 'ВерсияДанных', 'ПометкаУдаления', 'Номер', 'Дата', 'Наименование', 'Выполнена', 'БизнесПроцесс'];
    default:
      return ['Ссылка'];
  }
}

const REF_PREFIX_TO_CAT: Record<string, MetadataCategoryKey> = {
  CatalogRef: 'Catalogs',
  DocumentRef: 'Documents',
  EnumRef: 'Enums',
  ChartOfCharacteristicTypesRef: 'ChartsOfCharacteristicTypes',
  ChartOfAccountsRef: 'ChartsOfAccounts',
  ChartOfCalculationTypesRef: 'ChartsOfCalculationTypes',
  ExchangePlanRef: 'ExchangePlans',
  BusinessProcessRef: 'BusinessProcesses',
  TaskRef: 'Tasks',
};

interface ResolvedQueryField {
  name: string;
  kind: 'std' | 'dim' | 'res' | 'attr';
  refObj?: IndexedObject;
  typeText?: string;
}

const OPERATORS = [
  '=',
  '<>',
  '>',
  '>=',
  '<',
  '<=',
  'В',
  'НЕ В',
  'В ИЕРАРХИИ',
  'ПОДОБНО',
  'ЕСТЬ NULL',
  'ЕСТЬ НЕ NULL',
  'МЕЖДУ',
];

const AGG_FUNCS: QueryAggregateFunc[] = [
  'СУММА',
  'КОЛИЧЕСТВО',
  'КОЛИЧЕСТВО РАЗЛИЧНЫХ',
  'МАКСИМУМ',
  'МИНИМУМ',
  'СРЕДНЕЕ',
];

export const QueryBuilderModal: React.FC<QueryBuilderModalProps> = ({
  open,
  inline = false,
  sessionKey,
  mode,
  initialQueryText,
  categoriesBySet,
  detailsCache,
  onLoadObjectDetails,
  onDraftChange,
  onClose,
  onConfirm,
}) => {
  const [doc, setDoc] = useState<QueryDocumentModel>(() => parse1CQuery(initialQueryText));
  const [activeBatchIdx, setActiveBatchIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<BuilderTab>('tables');
  const [dbSearch, setDbSearch] = useState('');
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({
    Documents: true,
    Catalogs: false,
    InformationRegisters: false,
    AccumulationRegisters: false,
  });
  const [expandedDbObjs, setExpandedDbObjs] = useState<Record<string, boolean>>({});
  const [expandedDbTs, setExpandedDbTs] = useState<Record<string, boolean>>({});
  const [expandedNestedRefs, setExpandedNestedRefs] = useState<Record<string, boolean>>({});
  const [expandedSelTables, setExpandedSelTables] = useState<Record<string, boolean>>({});
  const [selectedDbSource, setSelectedDbSource] = useState<{
    sourcePath: string;
    isTemp?: boolean;
  } | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedTableField, setSelectedTableField] = useState<string | null>(null);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);

  const [editingVirtualTableId, setEditingVirtualTableId] = useState<string | null>(null);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [showQueryTextOverlay, setShowQueryTextOverlay] = useState(false);
  const [manualQueryText, setManualQueryText] = useState('');

  // Re-initialize when modal opens
  useEffect(() => {
    if (!open) return;
    const parsed = parse1CQuery(initialQueryText);
    setDoc(parsed);
    setActiveBatchIdx(0);
    setActiveTab('tables');
    setShowQueryTextOverlay(false);
    setEditingVirtualTableId(null);
    setEditingFieldId(null);
    const exp: Record<string, boolean> = {};
    for (const t of parsed.batches[0]?.tables ?? []) {
      exp[t.id] = true;
    }
    setExpandedSelTables(exp);
  }, [open, sessionKey]);

  // Deduplicated metadata index across source sets (configuration + extensions)
  const objectsByCategory = useMemo(() => {
    const map = new Map<MetadataCategoryKey, IndexedObject[]>();
    const seen = new Map<string, IndexedObject>();

    for (const cats of Object.values(categoriesBySet)) {
      for (const cat of cats) {
        for (const obj of cat.objects) {
          const key = `${cat.key}:${obj.name.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.set(key, obj);
            const arr = map.get(cat.key) ?? [];
            arr.push(obj);
            map.set(cat.key, arr);
          }
        }
      }
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    }
    return map;
  }, [categoriesBySet]);

  const findIndexedObjectBySource = (sourcePath: string): {
    obj?: IndexedObject;
    category?: MetadataCategoryKey;
    subName?: string;
    subKind: 'main' | 'ts' | 'virtual';
  } => {
    const parts = sourcePath.split('.');
    if (parts.length < 2) return { subKind: 'main' };
    const catKey = RU_PREFIX_TO_CAT[parts[0].toLowerCase()];
    if (!catKey) return { subKind: 'main' };
    const objName = parts[1];
    const list = objectsByCategory.get(catKey) ?? [];
    const obj = list.find((o) => o.name.toLowerCase() === objName.toLowerCase());
    if (parts.length >= 3) {
      const third = parts[2];
      const vList = VIRTUAL_TABLES[catKey] ?? [];
      const isVirt = vList.some((v) => v.name.toLowerCase() === third.toLowerCase());
      return { obj, category: catKey, subName: third, subKind: isVirt ? 'virtual' : 'ts' };
    }
    return { obj, category: catKey, subKind: 'main' };
  };

  const batch: QueryBatchModel = doc.batches[activeBatchIdx] ?? doc.batches[0] ?? createEmptyBatch();

  // Auto-load XML details for any selected table in active batch so real fields appear immediately
  useEffect(() => {
    if (!open) return;
    for (const tbl of batch.tables) {
      if (tbl.isTempTable) continue;
      const found = findIndexedObjectBySource(tbl.sourcePath);
      if (found.obj && !detailsCache[found.obj.id]) {
        onLoadObjectDetails(found.obj).catch(() => undefined);
      }
    }
  }, [open, batch.tables, detailsCache]);

  const updateBatch = (updater: (b: QueryBatchModel) => QueryBatchModel) => {
    setDoc((prev) => ({
      batches: prev.batches.map((b, idx) => (idx === activeBatchIdx ? updater(b) : b)),
    }));
  };

  // Temp tables created in earlier batches
  const previousTempTables = useMemo(() => {
    const out: { name: string; fields: string[] }[] = [];
    for (let i = 0; i < activeBatchIdx; i += 1) {
      const b = doc.batches[i];
      if (b.batchType === 'SELECT' && b.tempTableName.trim()) {
        const fNames = [
          ...b.fields.map((f) => f.alias.trim() || defaultAliasForField(f.expression)).filter(Boolean),
          ...b.aggregates.map((a) => a.alias.trim() || defaultAliasForField(a.expression)).filter(Boolean),
        ];
        out.push({ name: b.tempTableName.trim(), fields: fNames });
      }
    }
    return out;
  }, [doc.batches, activeBatchIdx]);

  const resolveRefObject = (rawTypes?: string[]): IndexedObject | undefined => {
    if (!rawTypes || rawTypes.length === 0) return undefined;
    // Only expand single-type reference fields (avoid ambiguous composite types)
    const refMatches: IndexedObject[] = [];
    for (const rt of rawTypes) {
      const m = rt.match(/^(?:cfg:)?([A-Za-z]+Ref)\.(.+)$/);
      if (!m) continue;
      const cat = REF_PREFIX_TO_CAT[m[1]];
      if (!cat) continue;
      const list = objectsByCategory.get(cat) ?? [];
      const found = list.find((o) => o.name.toLowerCase() === m[2].toLowerCase());
      if (found) refMatches.push(found);
    }
    return refMatches.length === 1 ? refMatches[0] : undefined;
  };

  const getFieldsForResolvedSource = (
    obj: IndexedObject | undefined,
    category: MetadataCategoryKey | undefined,
    subKind: 'main' | 'ts' | 'virtual',
    subName?: string
  ): ResolvedQueryField[] => {
    const out: ResolvedQueryField[] = [];
    const seen = new Set<string>();
    const push = (
      name: string,
      kind: 'std' | 'dim' | 'res' | 'attr',
      refObj?: IndexedObject,
      typeText?: string
    ) => {
      const low = name.toLowerCase();
      if (!name || seen.has(low)) return;
      seen.add(low);
      out.push({ name, kind, refObj, typeText });
    };

    for (const sf of getStandardFieldsForSource(category, subKind, subName)) {
      let stdRef: IndexedObject | undefined;
      if (sf === 'Родитель' && obj && category === 'Catalogs') stdRef = obj;
      else if (sf === 'Ссылка' && subKind === 'ts' && obj) stdRef = obj;
      push(sf, 'std', stdRef);
    }

    const details = obj ? detailsCache[obj.id] : undefined;
    if (details) {
      if (subKind === 'ts' && subName) {
        const ts = details.tabularSections.find((t) => t.name.toLowerCase() === subName.toLowerCase());
        for (const a of ts?.attributes ?? []) {
          push(a.name, 'attr', resolveRefObject(a.rawTypes), a.typeText);
        }
      } else {
        for (const d of details.dimensions) {
          push(d.name, 'dim', resolveRefObject(d.rawTypes), d.typeText);
        }
        for (const r of details.resources) {
          const rRef = resolveRefObject(r.rawTypes);
          if (subKind === 'virtual' && category === 'AccumulationRegisters') {
            if (subName === 'Остатки') {
              push(`${r.name}Остаток`, 'res', undefined, r.typeText);
            } else if (subName === 'Обороты') {
              push(`${r.name}Оборот`, 'res', undefined, r.typeText);
              push(`${r.name}Приход`, 'res', undefined, r.typeText);
              push(`${r.name}Расход`, 'res', undefined, r.typeText);
            } else if (subName === 'ОстаткиИОбороты') {
              push(`${r.name}НачальныйОстаток`, 'res', undefined, r.typeText);
              push(`${r.name}Приход`, 'res', undefined, r.typeText);
              push(`${r.name}Расход`, 'res', undefined, r.typeText);
              push(`${r.name}Оборот`, 'res', undefined, r.typeText);
              push(`${r.name}КонечныйОстаток`, 'res', undefined, r.typeText);
            } else {
              push(r.name, 'res', rRef, r.typeText);
            }
          } else {
            push(r.name, 'res', rRef, r.typeText);
          }
        }
        if (subKind !== 'virtual' || category === 'InformationRegisters') {
          for (const a of details.attributes) {
            push(a.name, 'attr', resolveRefObject(a.rawTypes), a.typeText);
          }
        }
      }
    }

    if (subKind === 'main' && category === 'Documents') {
      push('Представление', 'std');
      push('МоментВремени', 'std');
    } else if (subKind === 'main' && category === 'Catalogs') {
      push('Представление', 'std');
    }

    return out;
  };

  const getFieldsForTable = (tbl: QueryTable): ResolvedQueryField[] => {
    if (tbl.isTempTable) {
      const tt = previousTempTables.find((t) => t.name.toLowerCase() === tbl.sourcePath.toLowerCase());
      return (tt?.fields ?? []).map((n) => ({ name: n, kind: 'attr' }));
    }
    const { obj, category, subName, subKind } = findIndexedObjectBySource(tbl.sourcePath);
    return getFieldsForResolvedSource(obj, category, subKind, subName);
  };

  // All qualified field suggestions across chosen tables (for Conditions / Grouping / Order / Totals)
  const allTableFieldPaths = useMemo(() => {
    const out: string[] = [];
    for (const tbl of batch.tables) {
      for (const f of getFieldsForTable(tbl)) {
        out.push(`${tbl.alias}.${f.name}`);
      }
    }
    return out;
  }, [batch.tables, detailsCache, previousTempTables]);

  const addTableToBatch = (sourcePath: string, isTemp = false) => {
    const alias = defaultAliasForSource(
      sourcePath,
      batch.tables.map((t) => t.alias)
    );
    const newTbl: QueryTable = {
      id: nextQueryUid('tbl'),
      sourcePath,
      virtualParams: '',
      alias,
      isTempTable: isTemp,
    };
    updateBatch((b) => {
      const nextTables = [...b.tables, newTbl];
      let nextJoins = b.joins;
      // Auto-create a LEFT JOIN stub when adding a 2nd+ table so user can wire it easily in Связи
      if (b.tables.length >= 1) {
        const prevAlias = b.tables[0].alias;
        nextJoins = [
          ...b.joins,
          {
            id: nextQueryUid('join'),
            joinType: 'ЛЕВОЕ',
            leftAlias: prevAlias,
            rightAlias: newTbl.alias,
            condition: `${prevAlias}.Ссылка = ${newTbl.alias}.Ссылка`,
          },
        ];
      }
      return { ...b, tables: nextTables, joins: nextJoins };
    });
    setExpandedSelTables((p) => ({ ...p, [newTbl.id]: true }));
    setSelectedTableId(newTbl.id);

    if (!isTemp) {
      const found = findIndexedObjectBySource(sourcePath);
      if (found.obj && !detailsCache[found.obj.id]) {
        onLoadObjectDetails(found.obj).catch(() => undefined);
      }
    }
  };

  const removeTableFromBatch = (tableId: string) => {
    const target = batch.tables.find((t) => t.id === tableId);
    if (!target) return;
    const prefix = `${target.alias}.`.toLowerCase();
    updateBatch((b) => ({
      ...b,
      tables: b.tables.filter((t) => t.id !== tableId),
      joins: b.joins.filter(
        (j) =>
          j.leftAlias.toLowerCase() !== target.alias.toLowerCase() &&
          j.rightAlias.toLowerCase() !== target.alias.toLowerCase()
      ),
      fields: b.fields.filter((f) => !f.expression.toLowerCase().startsWith(prefix)),
    }));
    if (selectedTableId === tableId) setSelectedTableId(null);
  };

  const addFieldToBatch = (expression: string, alias?: string) => {
    const cleanExpr = expression.trim();
    if (!cleanExpr) return;
    const defAlias = alias !== undefined ? alias : defaultAliasForField(cleanExpr);
    const nf: QueryField = {
      id: nextQueryUid('fld'),
      expression: cleanExpr,
      alias: defAlias,
    };
    updateBatch((b) => ({ ...b, fields: [...b.fields, nf] }));
    setSelectedFieldId(nf.id);
  };

  const addAllFieldsOfSelectedTable = () => {
    const tbl = batch.tables.find((t) => t.id === selectedTableId) ?? batch.tables[0];
    if (!tbl) return;
    const flds = getFieldsForTable(tbl);
    if (flds.length === 0) return;
    const existing = new Set(batch.fields.map((f) => f.expression.toLowerCase()));
    const toAdd: QueryField[] = [];
    for (const f of flds) {
      const expr = `${tbl.alias}.${f.name}`;
      if (!existing.has(expr.toLowerCase())) {
        toAdd.push({ id: nextQueryUid('fld'), expression: expr, alias: f.name });
      }
    }
    if (toAdd.length > 0) {
      updateBatch((b) => ({ ...b, fields: [...b.fields, ...toAdd] }));
    }
  };

  const moveField = (fieldId: string, dir: -1 | 1) => {
    updateBatch((b) => {
      const idx = b.fields.findIndex((f) => f.id === fieldId);
      if (idx === -1) return b;
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= b.fields.length) return b;
      const arr = [...b.fields];
      const [item] = arr.splice(idx, 1);
      arr.splice(nextIdx, 0, item);
      return { ...b, fields: arr };
    });
  };

  const generatedText = useMemo(() => generate1CQuery(doc), [doc]);

  // Persist draft text back to tab payload so switching tabs never loses work
  useEffect(() => {
    if (!open || !onDraftChange) return;
    if (generatedText && generatedText !== initialQueryText) {
      onDraftChange(generatedText);
    }
  }, [generatedText, open]);

  const handleOpenQueryPreview = () => {
    setManualQueryText(generatedText);
    setShowQueryTextOverlay(true);
  };

  const handleApplyManualQuery = () => {
    const parsed = parse1CQuery(manualQueryText);
    setDoc(parsed);
    setActiveBatchIdx(0);
    setShowQueryTextOverlay(false);
  };

  const handleOk = () => {
    const finalText = showQueryTextOverlay ? manualQueryText.trim() : generatedText.trim();
    onConfirm(finalText, mode);
  };

  const qbPad = (depth: number, hasChevron: boolean): React.CSSProperties => ({
    paddingLeft: depth * 18 + 8 + (hasChevron ? 0 : 19),
  });

  const renderFieldIcon = (kind: 'std' | 'dim' | 'res' | 'attr') => {
    if (kind === 'dim') return <IconDimension />;
    if (kind === 'res') return <IconResource />;
    return <IconAttributePill />;
  };

  const addDbFieldDirectly = (tableSourcePath: string, relativeFieldPath: string) => {
    let existingTbl = batch.tables.find(
      (t) => t.sourcePath.toLowerCase() === tableSourcePath.toLowerCase()
    );
    let alias = existingTbl?.alias;
    if (!existingTbl) {
      alias = defaultAliasForSource(
        tableSourcePath,
        batch.tables.map((t) => t.alias)
      );
      addTableToBatch(tableSourcePath, false);
    }
    const expr = `${alias}.${relativeFieldPath}`;
    const aliasName = relativeFieldPath.replace(/\./g, '');
    addFieldToBatch(expr, aliasName);
  };

  const renderNestedFieldNodes = (
    fields: ResolvedQueryField[],
    depth: number,
    keyPrefix: string,
    exprPrefix: string,
    modeKind: 'db' | 'table',
    ownerInfo: { tableSourcePath?: string; tableId?: string }
  ): React.ReactNode => {
    return fields.map((f) => {
      const nodeKey = `${keyPrefix}.${f.name}`;
      const fullExpr = exprPrefix ? `${exprPrefix}.${f.name}` : f.name;
      const canExpandRef = Boolean(f.refObj) && depth < 6;
      const isExpanded = Boolean(expandedNestedRefs[nodeKey]);
      const refDetails = f.refObj ? detailsCache[f.refObj.id] : undefined;

      return (
        <div key={nodeKey}>
          <div
            className={`qb-tree-row qb-tree-field ${
              modeKind === 'table' && selectedTableField === fullExpr ? 'selected' : ''
            }`}
            style={qbPad(depth, canExpandRef)}
            onClick={() => {
              if (modeKind === 'table' && ownerInfo.tableId) {
                setSelectedTableId(ownerInfo.tableId);
                setSelectedTableField(fullExpr);
              } else if (ownerInfo.tableSourcePath) {
                setSelectedDbSource({ sourcePath: ownerInfo.tableSourcePath });
              }
            }}
            onDoubleClick={() => {
              if (modeKind === 'table') {
                const lastPart = fullExpr.split('.').slice(1).join('');
                addFieldToBatch(fullExpr, lastPart || f.name);
              } else if (ownerInfo.tableSourcePath) {
                addDbFieldDirectly(ownerInfo.tableSourcePath, fullExpr);
              }
            }}
            title={
              modeKind === 'table'
                ? `${fullExpr}${f.typeText ? ` (${f.typeText})` : ''} — двойной клик чтобы добавить в Поля`
                : `${f.name}${f.typeText ? ` (${f.typeText})` : ''} — двойной клик чтобы добавить в запрос`
            }
          >
            {canExpandRef && (
              <span
                className="qb-chevron"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !isExpanded;
                  setExpandedNestedRefs((p) => ({ ...p, [nodeKey]: next }));
                  if (next && f.refObj && !refDetails) {
                    onLoadObjectDetails(f.refObj).catch(() => undefined);
                  }
                }}
              >
                {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </span>
            )}
            {renderFieldIcon(f.kind)}
            <span className="qb-truncate">{f.name}</span>
          </div>
          {canExpandRef && isExpanded && f.refObj && (
            refDetails ? (
              renderNestedFieldNodes(
                getFieldsForResolvedSource(f.refObj, f.refObj.category, 'main'),
                depth + 1,
                nodeKey,
                fullExpr,
                modeKind,
                ownerInfo
              )
            ) : (
              <div className="qb-tree-loading" style={qbPad(depth + 1, false)}>
                Загрузка...
              </div>
            )
          )}
        </div>
      );
    });
  };

  if (!open) return null;

  const q = dbSearch.trim().toLowerCase();

  const content = (
    <div
      className={inline ? 'qb-tab-root' : 'modal-dialog qb-modal'}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="modal-header qb-header">
        <div className="qb-header-title">
          <Database size={15} className="accent-blue" />
          <span>
            {mode === 'with-processing'
              ? 'Конструктор запроса с обработкой результата'
              : 'Конструктор запроса'}
          </span>
          {doc.batches.length > 1 && (
            <span className="qb-batch-pill">
              Пакет {activeBatchIdx + 1} / {doc.batches.length}
            </span>
          )}
        </div>
        {!inline && (
          <button className="icon-btn" onClick={onClose} title="Закрыть (Esc)">
            <X size={15} />
          </button>
        )}
      </div>

        {/* 1C-style Tab Bar */}
        <div className="qb-tabs">
          {(
            [
              { id: 'tables', label: 'Таблицы и поля' },
              { id: 'joins', label: `Связи${batch.joins.length ? ` (${batch.joins.length})` : ''}` },
              {
                id: 'grouping',
                label: `Группировка${batch.groupBy.length || batch.aggregates.length ? ` (${batch.groupBy.length + batch.aggregates.length})` : ''}`,
              },
              {
                id: 'conditions',
                label: `Условия${batch.conditions.length ? ` (${batch.conditions.length})` : ''}`,
              },
              { id: 'extra', label: 'Дополнительно' },
              { id: 'aliases', label: 'Объединения/Псевдонимы' },
              {
                id: 'order',
                label: `Порядок${batch.orderBy.length ? ` (${batch.orderBy.length})` : ''}`,
              },
              {
                id: 'totals',
                label: `Итоги${batch.totalsAggregates.length || batch.totalsGeneral ? ' *' : ''}`,
              },
              {
                id: 'batch',
                label: `Пакет запросов${doc.batches.length > 1 ? ` (${doc.batches.length})` : ''}`,
              },
            ] as { id: BuilderTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className={`qb-tab ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Main Tab Content */}
        <div className="qb-body">
          {/* TAB 1: ТАБЛИЦЫ И ПОЛЯ (classic 3-column 1C layout) */}
          {activeTab === 'tables' && (
            <div className="qb-three-col">
              {/* Column 1: База данных */}
              <div className="qb-col qb-col-db">
                <div className="qb-col-head">
                  <span>База данных</span>
                  <div className="qb-search-inline">
                    <Search size={12} />
                    <input
                      type="text"
                      value={dbSearch}
                      onChange={(e) => setDbSearch(e.target.value)}
                      placeholder="Поиск..."
                    />
                    {dbSearch && (
                      <button type="button" onClick={() => setDbSearch('')}>
                        ×
                      </button>
                    )}
                  </div>
                </div>
                <div className="qb-col-scroll">
                  {/* Previous Temp Tables */}
                  {previousTempTables.length > 0 && (
                    <div className="qb-tree-group">
                      <div className="qb-tree-row qb-tree-cat">
                        <ChevronDown size={12} />
                        <Table2 size={13} />
                        <span>Временные таблицы</span>
                      </div>
                      {previousTempTables.map((tt) => (
                        <div
                          key={tt.name}
                          className={`qb-tree-row qb-tree-item ${
                            selectedDbSource?.sourcePath === tt.name ? 'selected' : ''
                          }`}
                          style={{ paddingLeft: 24 }}
                          onClick={() => setSelectedDbSource({ sourcePath: tt.name, isTemp: true })}
                          onDoubleClick={() => addTableToBatch(tt.name, true)}
                        >
                          <Table2 size={12} />
                          <span>{tt.name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {QUERY_CATEGORY_ORDER.map((catSpec) => {
                    const allObjs = objectsByCategory.get(catSpec.key) ?? [];
                    const filtered = q
                      ? allObjs.filter(
                          (o) =>
                            o.name.toLowerCase().includes(q) ||
                            o.synonym.toLowerCase().includes(q)
                        )
                      : allObjs;
                    if (q && filtered.length === 0) return null;
                    const isOpen = Boolean(q || expandedCats[catSpec.key]);
                    const vTables = VIRTUAL_TABLES[catSpec.key] ?? [];

                    return (
                      <div key={catSpec.key} className="qb-tree-group">
                        <div
                          className="qb-tree-row qb-tree-cat"
                          onClick={() =>
                            setExpandedCats((p) => ({ ...p, [catSpec.key]: !p[catSpec.key] }))
                          }
                        >
                          {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                          <IconCategory category={catSpec.key} />
                          <span>
                            {catSpec.label}{' '}
                            <span className="qb-muted">({filtered.length})</span>
                          </span>
                        </div>
                        {isOpen &&
                          filtered.map((obj) => {
                            const srcPath = `${catSpec.ruPrefix}.${obj.name}`;
                            const objOpen = Boolean(expandedDbObjs[obj.id]);
                            const details = detailsCache[obj.id];
                            const objFields = details
                              ? getFieldsForResolvedSource(obj, catSpec.key, 'main')
                              : [];

                            return (
                              <div key={obj.id}>
                                <div
                                  className={`qb-tree-row qb-tree-item ${
                                    selectedDbSource?.sourcePath === srcPath ? 'selected' : ''
                                  }`}
                                  style={qbPad(1, true)}
                                  onClick={() => setSelectedDbSource({ sourcePath: srcPath })}
                                  onDoubleClick={() => addTableToBatch(srcPath)}
                                  title={`${srcPath}${obj.synonym ? ` (${obj.synonym})` : ''} — двойной клик чтобы добавить`}
                                >
                                  <span
                                    className="qb-chevron"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const nextOpen = !objOpen;
                                      setExpandedDbObjs((p) => ({ ...p, [obj.id]: nextOpen }));
                                      if (nextOpen && !details) {
                                        onLoadObjectDetails(obj).catch(() => undefined);
                                      }
                                    }}
                                  >
                                    {objOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                  </span>
                                  <IconCategory category={catSpec.key} />
                                  <span className="qb-truncate">{obj.name}</span>
                                </div>

                                {objOpen && (
                                  <div>
                                    {vTables.map((vt) => {
                                      const vPath = `${srcPath}.${vt.name}`;
                                      return (
                                        <div
                                          key={vt.name}
                                          className={`qb-tree-row qb-tree-sub ${
                                            selectedDbSource?.sourcePath === vPath ? 'selected' : ''
                                          }`}
                                          style={qbPad(2, false)}
                                          onClick={() => setSelectedDbSource({ sourcePath: vPath })}
                                          onDoubleClick={() => addTableToBatch(vPath)}
                                          title={`Виртуальная таблица ${vPath}`}
                                        >
                                          <Table2 size={12} className="accent-blue" />
                                          <span className="qb-truncate">{vt.label}</span>
                                        </div>
                                      );
                                    })}

                                    {!details ? (
                                      <div className="qb-tree-loading" style={qbPad(2, false)}>
                                        Загрузка полей...
                                      </div>
                                    ) : (
                                      <>
                                        {renderNestedFieldNodes(
                                          objFields,
                                          2,
                                          `db:${obj.id}`,
                                          '',
                                          'db',
                                          { tableSourcePath: srcPath }
                                        )}

                                        {details.tabularSections.map((ts) => {
                                          const tsPath = `${srcPath}.${ts.name}`;
                                          const tsKey = `dbts:${obj.id}:${ts.name}`;
                                          const tsOpen = Boolean(expandedDbTs[tsKey]);
                                          const tsFields = getFieldsForResolvedSource(
                                            obj,
                                            catSpec.key,
                                            'ts',
                                            ts.name
                                          );
                                          return (
                                            <div key={ts.name}>
                                              <div
                                                className={`qb-tree-row qb-tree-sub ${
                                                  selectedDbSource?.sourcePath === tsPath ? 'selected' : ''
                                                }`}
                                                style={qbPad(2, true)}
                                                onClick={() => setSelectedDbSource({ sourcePath: tsPath })}
                                                onDoubleClick={() => addTableToBatch(tsPath)}
                                                title={`Табличная часть ${tsPath}`}
                                              >
                                                <span
                                                  className="qb-chevron"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setExpandedDbTs((p) => ({ ...p, [tsKey]: !tsOpen }));
                                                  }}
                                                >
                                                  {tsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                                                </span>
                                                <IconTabularSection />
                                                <span className="qb-truncate">{ts.name}</span>
                                              </div>
                                              {tsOpen &&
                                                renderNestedFieldNodes(
                                                  tsFields,
                                                  3,
                                                  tsKey,
                                                  '',
                                                  'db',
                                                  { tableSourcePath: tsPath }
                                                )}
                                            </div>
                                          );
                                        })}
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Transfer arrows 1 -> 2 */}
              <div className="qb-transfer-col">
                <button
                  type="button"
                  className="qb-arrow-btn"
                  disabled={!selectedDbSource}
                  onClick={() =>
                    selectedDbSource &&
                    addTableToBatch(selectedDbSource.sourcePath, selectedDbSource.isTemp)
                  }
                  title="Добавить выбранную таблицу в запрос"
                >
                  &gt;
                </button>
                <button
                  type="button"
                  className="qb-arrow-btn"
                  disabled={!selectedTableId}
                  onClick={() => selectedTableId && removeTableFromBatch(selectedTableId)}
                  title="Убрать выбранную таблицу из запроса"
                >
                  &lt;
                </button>
                <button
                  type="button"
                  className="qb-arrow-btn"
                  disabled={batch.tables.length === 0}
                  onClick={() =>
                    updateBatch((b) => ({ ...b, tables: [], joins: [], fields: [] }))
                  }
                  title="Очистить все таблицы"
                >
                  &lt;&lt;
                </button>
              </div>

              {/* Column 2: Таблицы */}
              <div className="qb-col qb-col-tables">
                <div className="qb-col-head">
                  <span>Таблицы</span>
                  <div className="qb-mini-actions">
                    <button
                      type="button"
                      className="qb-mini-btn"
                      disabled={!selectedTableId}
                      onClick={() =>
                        selectedTableId &&
                        setEditingVirtualTableId((prev) =>
                          prev === selectedTableId ? null : selectedTableId
                        )
                      }
                      title="Параметры виртуальной таблицы / псевдоним"
                    >
                      <Settings2 size={12} />
                    </button>
                    <button
                      type="button"
                      className="qb-mini-btn"
                      disabled={!selectedTableId}
                      onClick={() => selectedTableId && removeTableFromBatch(selectedTableId)}
                      title="Удалить выбранную таблицу"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {editingVirtualTableId && (() => {
                  const t = batch.tables.find((x) => x.id === editingVirtualTableId);
                  if (!t) return null;
                  return (
                    <div className="qb-inline-editor">
                      <div className="qb-inline-row">
                        <label>Псевдоним (КАК):</label>
                        <input
                          type="text"
                          value={t.alias}
                          onChange={(e) => {
                            const nextAlias = e.target.value;
                            updateBatch((b) => ({
                              ...b,
                              tables: b.tables.map((x) =>
                                x.id === t.id ? { ...x, alias: nextAlias } : x
                              ),
                            }));
                          }}
                        />
                      </div>
                      <div className="qb-inline-row">
                        <label>Параметры вирт. таблицы:</label>
                        <input
                          type="text"
                          value={t.virtualParams}
                          placeholder="&Дата, Склад = &Склад"
                          onChange={(e) => {
                            const val = e.target.value;
                            updateBatch((b) => ({
                              ...b,
                              tables: b.tables.map((x) =>
                                x.id === t.id ? { ...x, virtualParams: val } : x
                              ),
                            }));
                          }}
                        />
                      </div>
                    </div>
                  );
                })()}

                <div className="qb-col-scroll">
                  {batch.tables.length === 0 ? (
                    <div className="qb-empty-hint">
                      Выберите таблицу слева (двойной клик или «&gt;»)
                    </div>
                  ) : (
                    batch.tables.map((tbl) => {
                      const isOpen = expandedSelTables[tbl.id] ?? true;
                      const tblFields = getFieldsForTable(tbl);
                      return (
                        <div key={tbl.id} className="qb-tree-group">
                          <div
                            className={`qb-tree-row qb-tree-table ${
                              selectedTableId === tbl.id && !selectedTableField ? 'selected' : ''
                            }`}
                            onClick={() => {
                              setSelectedTableId(tbl.id);
                              setSelectedTableField(null);
                            }}
                            onDoubleClick={() =>
                              setExpandedSelTables((p) => ({ ...p, [tbl.id]: !isOpen }))
                            }
                            title={`${tbl.sourcePath}${tbl.virtualParams ? `(${tbl.virtualParams})` : ''} КАК ${tbl.alias}`}
                          >
                            <span
                              className="qb-chevron"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedSelTables((p) => ({ ...p, [tbl.id]: !isOpen }));
                              }}
                            >
                              {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                            </span>
                            <Table2 size={13} className="accent-blue" />
                            <span className="qb-truncate">{tbl.alias}</span>
                            {tbl.virtualParams && (
                              <span className="qb-param-badge">({tbl.virtualParams})</span>
                            )}
                          </div>
                          {isOpen &&
                            renderNestedFieldNodes(
                              tblFields,
                              1,
                              `tbl:${tbl.id}`,
                              tbl.alias,
                              'table',
                              { tableId: tbl.id }
                            )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Transfer arrows 2 -> 3 */}
              <div className="qb-transfer-col">
                <button
                  type="button"
                  className="qb-arrow-btn"
                  disabled={!selectedTableField}
                  onClick={() => selectedTableField && addFieldToBatch(selectedTableField)}
                  title="Добавить выбранное поле"
                >
                  &gt;
                </button>
                <button
                  type="button"
                  className="qb-arrow-btn"
                  disabled={batch.tables.length === 0}
                  onClick={addAllFieldsOfSelectedTable}
                  title="Добавить все поля выбранной таблицы"
                >
                  &gt;&gt;
                </button>
                <button
                  type="button"
                  className="qb-arrow-btn"
                  disabled={!selectedFieldId}
                  onClick={() => {
                    if (!selectedFieldId) return;
                    updateBatch((b) => ({
                      ...b,
                      fields: b.fields.filter((f) => f.id !== selectedFieldId),
                    }));
                    setSelectedFieldId(null);
                  }}
                  title="Убрать выбранное поле"
                >
                  &lt;
                </button>
                <button
                  type="button"
                  className="qb-arrow-btn"
                  disabled={batch.fields.length === 0}
                  onClick={() => updateBatch((b) => ({ ...b, fields: [] }))}
                  title="Очистить все поля"
                >
                  &lt;&lt;
                </button>
              </div>

              {/* Column 3: Поля */}
              <div className="qb-col qb-col-fields">
                <div className="qb-col-head">
                  <span>Поля</span>
                  <div className="qb-mini-actions">
                    <button
                      type="button"
                      className="qb-mini-btn"
                      onClick={() => {
                        const nf: QueryField = {
                          id: nextQueryUid('fld'),
                          expression: 'ЕСТЬNULL(, 0)',
                          alias: 'НовоеПоле',
                        };
                        updateBatch((b) => ({ ...b, fields: [...b.fields, nf] }));
                        setSelectedFieldId(nf.id);
                        setEditingFieldId(nf.id);
                      }}
                      title="Добавить произвольное выражение"
                    >
                      <Plus size={12} />
                    </button>
                    <button
                      type="button"
                      className="qb-mini-btn"
                      disabled={!selectedFieldId}
                      onClick={() =>
                        selectedFieldId &&
                        setEditingFieldId((prev) =>
                          prev === selectedFieldId ? null : selectedFieldId
                        )
                      }
                      title="Редактировать выражение"
                    >
                      <Edit3 size={12} />
                    </button>
                    <button
                      type="button"
                      className="qb-mini-btn"
                      disabled={!selectedFieldId}
                      onClick={() => selectedFieldId && moveField(selectedFieldId, -1)}
                      title="Переместить вверх"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      className="qb-mini-btn"
                      disabled={!selectedFieldId}
                      onClick={() => selectedFieldId && moveField(selectedFieldId, 1)}
                      title="Переместить вниз"
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button
                      type="button"
                      className="qb-mini-btn"
                      disabled={!selectedFieldId}
                      onClick={() => {
                        if (!selectedFieldId) return;
                        updateBatch((b) => ({
                          ...b,
                          fields: b.fields.filter((f) => f.id !== selectedFieldId),
                        }));
                        setSelectedFieldId(null);
                      }}
                      title="Удалить поле"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {editingFieldId && (() => {
                  const f = batch.fields.find((x) => x.id === editingFieldId);
                  if (!f) return null;
                  return (
                    <div className="qb-inline-editor">
                      <div className="qb-inline-row">
                        <label>Выражение:</label>
                        <input
                          type="text"
                          value={f.expression}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateBatch((b) => ({
                              ...b,
                              fields: b.fields.map((x) =>
                                x.id === f.id ? { ...x, expression: val } : x
                              ),
                            }));
                          }}
                        />
                      </div>
                      <div className="qb-inline-row">
                        <label>Псевдоним (КАК):</label>
                        <input
                          type="text"
                          value={f.alias}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateBatch((b) => ({
                              ...b,
                              fields: b.fields.map((x) =>
                                x.id === f.id ? { ...x, alias: val } : x
                              ),
                            }));
                          }}
                        />
                      </div>
                    </div>
                  );
                })()}

                <div className="qb-col-scroll">
                  {batch.fields.length === 0 ? (
                    <div className="qb-empty-hint">
                      Добавьте поля из таблиц (двойной клик или «&gt;»)
                    </div>
                  ) : (
                    batch.fields.map((f) => (
                      <div
                        key={f.id}
                        className={`qb-tree-row qb-tree-field ${
                          selectedFieldId === f.id ? 'selected' : ''
                        }`}
                        onClick={() => setSelectedFieldId(f.id)}
                        onDoubleClick={() => setEditingFieldId(f.id)}
                      >
                        <span className="qb-field-dot kind-attr" />
                        <span className="qb-truncate">{f.expression}</span>
                        {f.alias && f.alias !== defaultAliasForField(f.expression) && (
                          <span className="qb-alias-hint">КАК {f.alias}</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: СВЯЗИ */}
          {activeTab === 'joins' && (
            <div className="qb-pane">
              <div className="qb-pane-toolbar">
                <button
                  type="button"
                  className="btn-secondary-xs"
                  disabled={batch.tables.length < 2}
                  onClick={() => {
                    const left = batch.tables[0]?.alias ?? '';
                    const right = batch.tables[1]?.alias ?? '';
                    const j: QueryJoin = {
                      id: nextQueryUid('join'),
                      joinType: 'ЛЕВОЕ',
                      leftAlias: left,
                      rightAlias: right,
                      condition: `${left}.Ссылка = ${right}.Ссылка`,
                    };
                    updateBatch((b) => ({ ...b, joins: [...b.joins, j] }));
                  }}
                >
                  <Plus size={12} /> Добавить связь
                </button>
                {batch.tables.length < 2 && (
                  <span className="qb-muted">
                    Для настройки связей добавьте минимум 2 таблицы на вкладке «Таблицы и поля».
                  </span>
                )}
              </div>
              <table className="qb-grid-table">
                <thead>
                  <tr>
                    <th style={{ width: 150 }}>Тип соединения</th>
                    <th style={{ width: 160 }}>Таблица 1</th>
                    <th style={{ width: 160 }}>Таблица 2</th>
                    <th>Условие связи (ПО)</th>
                    <th style={{ width: 36 }} />
                  </tr>
                </thead>
                <tbody>
                  {batch.joins.map((j) => (
                    <tr key={j.id}>
                      <td>
                        <select
                          value={j.joinType}
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              joins: b.joins.map((x) =>
                                x.id === j.id ? { ...x, joinType: e.target.value as QueryJoinType } : x
                              ),
                            }))
                          }
                        >
                          <option value="ЛЕВОЕ">ЛЕВОЕ</option>
                          <option value="ПРАВОЕ">ПРАВОЕ</option>
                          <option value="ВНУТРЕННЕЕ">ВНУТРЕННЕЕ</option>
                          <option value="ПОЛНОЕ">ПОЛНОЕ</option>
                        </select>
                      </td>
                      <td>
                        <select
                          value={j.leftAlias}
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              joins: b.joins.map((x) =>
                                x.id === j.id ? { ...x, leftAlias: e.target.value } : x
                              ),
                            }))
                          }
                        >
                          {batch.tables.map((t) => (
                            <option key={t.id} value={t.alias}>
                              {t.alias}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          value={j.rightAlias}
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              joins: b.joins.map((x) =>
                                x.id === j.id ? { ...x, rightAlias: e.target.value } : x
                              ),
                            }))
                          }
                        >
                          {batch.tables.map((t) => (
                            <option key={t.id} value={t.alias}>
                              {t.alias}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="text"
                          value={j.condition}
                          placeholder="Т1.Номенклатура = Т2.Ссылка"
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              joins: b.joins.map((x) =>
                                x.id === j.id ? { ...x, condition: e.target.value } : x
                              ),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="qb-mini-btn"
                          onClick={() =>
                            updateBatch((b) => ({
                              ...b,
                              joins: b.joins.filter((x) => x.id !== j.id),
                            }))
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {batch.joins.length === 0 && (
                    <tr>
                      <td colSpan={5} className="qb-empty-cell">
                        Нет связей между таблицами
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3: ГРУППИРОВКА */}
          {activeTab === 'grouping' && (
            <div className="qb-split-pane">
              <div className="qb-subpane">
                <div className="qb-col-head">
                  <span>Группируемые поля (СГРУППИРОВАТЬ ПО)</span>
                  <button
                    type="button"
                    className="qb-mini-btn"
                    onClick={() => {
                      const def = batch.fields[0]?.expression || allTableFieldPaths[0] || '';
                      updateBatch((b) => ({ ...b, groupBy: [...b.groupBy, def] }));
                    }}
                    title="Добавить поле группировки"
                  >
                    <Plus size={12} />
                  </button>
                </div>
                <div className="qb-col-scroll qb-pad">
                  {batch.groupBy.map((g, idx) => (
                    <div key={idx} className="qb-row-inline">
                      <input
                        type="text"
                        list="qb-all-fields-datalist"
                        value={g}
                        onChange={(e) =>
                          updateBatch((b) => ({
                            ...b,
                            groupBy: b.groupBy.map((x, i) => (i === idx ? e.target.value : x)),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="qb-mini-btn"
                        onClick={() =>
                          updateBatch((b) => ({
                            ...b,
                            groupBy: b.groupBy.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  {batch.groupBy.length === 0 && (
                    <div className="qb-empty-hint">
                      Нажмите «+», чтобы добавить поле в СГРУППИРОВАТЬ ПО.
                    </div>
                  )}
                </div>
              </div>

              <div className="qb-subpane">
                <div className="qb-col-head">
                  <span>Суммируемые поля (Агрегатные функции)</span>
                  <button
                    type="button"
                    className="qb-mini-btn"
                    onClick={() => {
                      const expr = allTableFieldPaths[0] || '';
                      updateBatch((b) => ({
                        ...b,
                        aggregates: [
                          ...b.aggregates,
                          {
                            id: nextQueryUid('agg'),
                            expression: expr,
                            func: 'СУММА',
                            alias: defaultAliasForField(expr),
                          },
                        ],
                      }));
                    }}
                    title="Добавить агрегатное поле"
                  >
                    <Plus size={12} />
                  </button>
                </div>
                <div className="qb-col-scroll qb-pad">
                  {batch.aggregates.map((a) => (
                    <div key={a.id} className="qb-row-inline">
                      <select
                        style={{ width: 145 }}
                        value={a.func}
                        onChange={(e) =>
                          updateBatch((b) => ({
                            ...b,
                            aggregates: b.aggregates.map((x) =>
                              x.id === a.id
                                ? { ...x, func: e.target.value as QueryAggregateFunc }
                                : x
                            ),
                          }))
                        }
                      >
                        {AGG_FUNCS.map((fn) => (
                          <option key={fn} value={fn}>
                            {fn}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        list="qb-all-fields-datalist"
                        value={a.expression}
                        placeholder="Таблица.Сумма"
                        onChange={(e) =>
                          updateBatch((b) => ({
                            ...b,
                            aggregates: b.aggregates.map((x) =>
                              x.id === a.id ? { ...x, expression: e.target.value } : x
                            ),
                          }))
                        }
                      />
                      <input
                        type="text"
                        style={{ width: 120 }}
                        value={a.alias}
                        placeholder="Псевдоним"
                        onChange={(e) =>
                          updateBatch((b) => ({
                            ...b,
                            aggregates: b.aggregates.map((x) =>
                              x.id === a.id ? { ...x, alias: e.target.value } : x
                            ),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="qb-mini-btn"
                        onClick={() =>
                          updateBatch((b) => ({
                            ...b,
                            aggregates: b.aggregates.filter((x) => x.id !== a.id),
                          }))
                        }
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  {batch.aggregates.length === 0 && (
                    <div className="qb-empty-hint">Нет агрегатных функций</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: УСЛОВИЯ (ГДЕ) */}
          {activeTab === 'conditions' && (
            <div className="qb-pane">
              <div className="qb-pane-toolbar">
                <button
                  type="button"
                  className="btn-secondary-xs"
                  onClick={() => {
                    const f = allTableFieldPaths[0] || '';
                    const pName = defaultAliasForField(f) || 'Параметр';
                    const c: QueryCondition = {
                      id: nextQueryUid('cond'),
                      logicalOp: 'И',
                      custom: false,
                      field: f,
                      operator: '=',
                      value: `&${pName}`,
                      rawExpression: '',
                    };
                    updateBatch((b) => ({ ...b, conditions: [...b.conditions, c] }));
                  }}
                >
                  <Plus size={12} /> Добавить условие
                </button>
              </div>
              <table className="qb-grid-table">
                <thead>
                  <tr>
                    <th style={{ width: 68 }}>Связка</th>
                    <th style={{ width: 70 }}>Произв.</th>
                    <th>Поле / Условие</th>
                    <th style={{ width: 135 }}>Сравнение</th>
                    <th>Значение / Параметр</th>
                    <th style={{ width: 36 }} />
                  </tr>
                </thead>
                <tbody>
                  {batch.conditions.map((c, idx) => (
                    <tr key={c.id}>
                      <td>
                        {idx === 0 ? (
                          <span className="qb-muted">ГДЕ</span>
                        ) : (
                          <select
                            value={c.logicalOp}
                            onChange={(e) =>
                              updateBatch((b) => ({
                                ...b,
                                conditions: b.conditions.map((x) =>
                                  x.id === c.id
                                    ? { ...x, logicalOp: e.target.value as 'И' | 'ИЛИ' }
                                    : x
                                ),
                              }))
                            }
                          >
                            <option value="И">И</option>
                            <option value="ИЛИ">ИЛИ</option>
                          </select>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={c.custom}
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              conditions: b.conditions.map((x) =>
                                x.id === c.id
                                  ? {
                                      ...x,
                                      custom: e.target.checked,
                                      rawExpression:
                                        x.rawExpression ||
                                        `${x.field} ${x.operator} ${x.value}`.trim(),
                                    }
                                  : x
                              ),
                            }))
                          }
                        />
                      </td>
                      {c.custom ? (
                        <td colSpan={3}>
                          <input
                            type="text"
                            value={c.rawExpression}
                            placeholder="Произвольное выражение условия ГДЕ..."
                            onChange={(e) =>
                              updateBatch((b) => ({
                                ...b,
                                conditions: b.conditions.map((x) =>
                                  x.id === c.id ? { ...x, rawExpression: e.target.value } : x
                                ),
                              }))
                            }
                          />
                        </td>
                      ) : (
                        <>
                          <td>
                            <input
                              type="text"
                              list="qb-all-fields-datalist"
                              value={c.field}
                              placeholder="Таблица.Поле"
                              onChange={(e) => {
                                const val = e.target.value;
                                updateBatch((b) => ({
                                  ...b,
                                  conditions: b.conditions.map((x) =>
                                    x.id === c.id ? { ...x, field: val } : x
                                  ),
                                }));
                              }}
                            />
                          </td>
                          <td>
                            <select
                              value={c.operator}
                              onChange={(e) =>
                                updateBatch((b) => ({
                                  ...b,
                                  conditions: b.conditions.map((x) =>
                                    x.id === c.id ? { ...x, operator: e.target.value } : x
                                  ),
                                }))
                              }
                            >
                              {OPERATORS.map((op) => (
                                <option key={op} value={op}>
                                  {op}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              type="text"
                              value={c.value}
                              disabled={c.operator === 'ЕСТЬ NULL' || c.operator === 'ЕСТЬ НЕ NULL'}
                              placeholder="&Параметр"
                              onChange={(e) =>
                                updateBatch((b) => ({
                                  ...b,
                                  conditions: b.conditions.map((x) =>
                                    x.id === c.id ? { ...x, value: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                          </td>
                        </>
                      )}
                      <td>
                        <button
                          type="button"
                          className="qb-mini-btn"
                          onClick={() =>
                            updateBatch((b) => ({
                              ...b,
                              conditions: b.conditions.filter((x) => x.id !== c.id),
                            }))
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {batch.conditions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="qb-empty-cell">
                        Нет условий отбора (ГДЕ)
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 5: ДОПОЛНИТЕЛЬНО */}
          {activeTab === 'extra' && (
            <div className="qb-pane qb-extra-grid">
              <div className="qb-extra-box">
                <div className="qb-extra-title">Выборка записей</div>
                <label className="qb-check-row">
                  <input
                    type="checkbox"
                    checked={batch.distinct}
                    onChange={(e) => updateBatch((b) => ({ ...b, distinct: e.target.checked }))}
                  />
                  <span>Без повторяющихся (РАЗЛИЧНЫЕ)</span>
                </label>
                <label className="qb-check-row">
                  <input
                    type="checkbox"
                    checked={batch.allowed}
                    onChange={(e) => updateBatch((b) => ({ ...b, allowed: e.target.checked }))}
                  />
                  <span>Разрешённые (РАЗРЕШЕННЫЕ)</span>
                </label>
                <label className="qb-check-row">
                  <input
                    type="checkbox"
                    checked={batch.autoOrder}
                    onChange={(e) => updateBatch((b) => ({ ...b, autoOrder: e.target.checked }))}
                  />
                  <span>Автоупорядочивание (АВТОУПОРЯДОЧИВАНИЕ)</span>
                </label>
                <label className="qb-check-row">
                  <input
                    type="checkbox"
                    checked={batch.forUpdate}
                    onChange={(e) => updateBatch((b) => ({ ...b, forUpdate: e.target.checked }))}
                  />
                  <span>Для изменения (ДЛЯ ИЗМЕНЕНИЯ)</span>
                </label>
                <div className="qb-inline-row" style={{ marginTop: 8 }}>
                  <label>Первые N записей (ПЕРВЫЕ):</label>
                  <input
                    type="number"
                    min={0}
                    style={{ width: 100 }}
                    value={batch.topN}
                    placeholder="Все"
                    onChange={(e) => updateBatch((b) => ({ ...b, topN: e.target.value }))}
                  />
                </div>
              </div>

              <div className="qb-extra-box">
                <div className="qb-extra-title">Тип запроса и временная таблица</div>
                <label className="qb-check-row">
                  <input
                    type="radio"
                    name="qb-batch-type"
                    checked={batch.batchType === 'SELECT' && !batch.tempTableName}
                    onChange={() =>
                      updateBatch((b) => ({
                        ...b,
                        batchType: 'SELECT',
                        tempTableName: '',
                      }))
                    }
                  />
                  <span>Выборка данных</span>
                </label>
                <label className="qb-check-row">
                  <input
                    type="radio"
                    name="qb-batch-type"
                    checked={batch.batchType === 'SELECT' && Boolean(batch.tempTableName)}
                    onChange={() =>
                      updateBatch((b) => ({
                        ...b,
                        batchType: 'SELECT',
                        tempTableName: b.tempTableName || `ВТ_Таблица${activeBatchIdx + 1}`,
                      }))
                    }
                  />
                  <span>Создание временной таблицы (ПОМЕСТИТЬ)</span>
                </label>
                <label className="qb-check-row">
                  <input
                    type="radio"
                    name="qb-batch-type"
                    checked={batch.batchType === 'DROP_TEMP'}
                    onChange={() =>
                      updateBatch((b) => ({
                        ...b,
                        batchType: 'DROP_TEMP',
                        dropTableName:
                          b.dropTableName || previousTempTables[0]?.name || 'ВТ_Таблица1',
                      }))
                    }
                  />
                  <span>Уничтожение временной таблицы (УНИЧТОЖИТЬ)</span>
                </label>

                {batch.batchType === 'SELECT' && (
                  <>
                    <div className="qb-inline-row" style={{ marginTop: 8 }}>
                      <label>Имя временной таблицы:</label>
                      <input
                        type="text"
                        value={batch.tempTableName}
                        placeholder="ВТ_Товары"
                        onChange={(e) =>
                          updateBatch((b) => ({ ...b, tempTableName: e.target.value }))
                        }
                      />
                    </div>
                    {batch.tempTableName.trim() && (
                      <div className="qb-inline-row" style={{ marginTop: 6 }}>
                        <label>Индексировать по (через запятую):</label>
                        <input
                          type="text"
                          value={batch.indexBy.join(', ')}
                          placeholder="Номенклатура, Характеристика"
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              indexBy: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            }))
                          }
                        />
                      </div>
                    )}
                  </>
                )}

                {batch.batchType === 'DROP_TEMP' && (
                  <div className="qb-inline-row" style={{ marginTop: 8 }}>
                    <label>Уничтожить таблицу:</label>
                    <input
                      type="text"
                      value={batch.dropTableName}
                      placeholder="ВТ_Таблица1"
                      onChange={(e) =>
                        updateBatch((b) => ({ ...b, dropTableName: e.target.value }))
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: ОБЪЕДИНЕНИЯ / ПСЕВДОНИМЫ */}
          {activeTab === 'aliases' && (
            <div className="qb-pane">
              <table className="qb-grid-table">
                <thead>
                  <tr>
                    <th>Поле / Выражение</th>
                    <th style={{ width: 260 }}>Псевдоним (КАК)</th>
                  </tr>
                </thead>
                <tbody>
                  {batch.fields.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <input
                          type="text"
                          value={f.expression}
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              fields: b.fields.map((x) =>
                                x.id === f.id ? { ...x, expression: e.target.value } : x
                              ),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={f.alias}
                          placeholder={defaultAliasForField(f.expression)}
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              fields: b.fields.map((x) =>
                                x.id === f.id ? { ...x, alias: e.target.value } : x
                              ),
                            }))
                          }
                        />
                      </td>
                    </tr>
                  ))}
                  {batch.fields.length === 0 && (
                    <tr>
                      <td colSpan={2} className="qb-empty-cell">
                        Нет выбранных полей
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 7: ПОРЯДОК */}
          {activeTab === 'order' && (
            <div className="qb-pane">
              <div className="qb-pane-toolbar">
                <button
                  type="button"
                  className="btn-secondary-xs"
                  onClick={() => {
                    const expr = batch.fields[0]?.expression || allTableFieldPaths[0] || '';
                    updateBatch((b) => ({
                      ...b,
                      orderBy: [
                        ...b.orderBy,
                        { id: nextQueryUid('ord'), expression: expr, direction: 'ВОЗР' },
                      ],
                    }));
                  }}
                >
                  <Plus size={12} /> Добавить поле сортировки
                </button>
              </div>
              <table className="qb-grid-table">
                <thead>
                  <tr>
                    <th>Поле</th>
                    <th style={{ width: 160 }}>Направление</th>
                    <th style={{ width: 36 }} />
                  </tr>
                </thead>
                <tbody>
                  {batch.orderBy.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <input
                          type="text"
                          list="qb-all-fields-datalist"
                          value={o.expression}
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              orderBy: b.orderBy.map((x) =>
                                x.id === o.id ? { ...x, expression: e.target.value } : x
                              ),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <select
                          value={o.direction}
                          onChange={(e) =>
                            updateBatch((b) => ({
                              ...b,
                              orderBy: b.orderBy.map((x) =>
                                x.id === o.id
                                  ? { ...x, direction: e.target.value as 'ВОЗР' | 'УБЫВ' }
                                  : x
                              ),
                            }))
                          }
                        >
                          <option value="ВОЗР">По возрастанию (ВОЗР)</option>
                          <option value="УБЫВ">По убыванию (УБЫВ)</option>
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="qb-mini-btn"
                          onClick={() =>
                            updateBatch((b) => ({
                              ...b,
                              orderBy: b.orderBy.filter((x) => x.id !== o.id),
                            }))
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {batch.orderBy.length === 0 && (
                    <tr>
                      <td colSpan={3} className="qb-empty-cell">
                        Сортировка (УПОРЯДОЧИТЬ ПО) не задана
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 8: ИТОГИ */}
          {activeTab === 'totals' && (
            <div className="qb-split-pane">
              <div className="qb-subpane">
                <div className="qb-col-head">
                  <span>Итоговые поля (ИТОГИ)</span>
                  <button
                    type="button"
                    className="qb-mini-btn"
                    onClick={() => {
                      const expr = batch.fields[0]?.alias || batch.fields[0]?.expression || '';
                      updateBatch((b) => ({
                        ...b,
                        totalsAggregates: [
                          ...b.totalsAggregates,
                          {
                            id: nextQueryUid('tot'),
                            expression: expr,
                            func: 'СУММА',
                            alias: '',
                          },
                        ],
                      }));
                    }}
                  >
                    <Plus size={12} />
                  </button>
                </div>
                <div className="qb-col-scroll qb-pad">
                  {batch.totalsAggregates.map((a) => (
                    <div key={a.id} className="qb-row-inline">
                      <select
                        style={{ width: 135 }}
                        value={a.func}
                        onChange={(e) =>
                          updateBatch((b) => ({
                            ...b,
                            totalsAggregates: b.totalsAggregates.map((x) =>
                              x.id === a.id
                                ? { ...x, func: e.target.value as QueryAggregateFunc }
                                : x
                            ),
                          }))
                        }
                      >
                        {AGG_FUNCS.map((fn) => (
                          <option key={fn} value={fn}>
                            {fn}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        list="qb-all-fields-datalist"
                        value={a.expression}
                        onChange={(e) =>
                          updateBatch((b) => ({
                            ...b,
                            totalsAggregates: b.totalsAggregates.map((x) =>
                              x.id === a.id ? { ...x, expression: e.target.value } : x
                            ),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="qb-mini-btn"
                        onClick={() =>
                          updateBatch((b) => ({
                            ...b,
                            totalsAggregates: b.totalsAggregates.filter((x) => x.id !== a.id),
                          }))
                        }
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  {batch.totalsAggregates.length === 0 && (
                    <div className="qb-empty-hint">Нет итоговых агрегатов</div>
                  )}
                </div>
              </div>

              <div className="qb-subpane">
                <div className="qb-col-head">
                  <span>Группировки итогов (ПО)</span>
                  <button
                    type="button"
                    className="qb-mini-btn"
                    onClick={() => {
                      const def = batch.fields[0]?.alias || batch.fields[0]?.expression || '';
                      updateBatch((b) => ({ ...b, totalsBy: [...b.totalsBy, def] }));
                    }}
                  >
                    <Plus size={12} />
                  </button>
                </div>
                <div className="qb-col-scroll qb-pad">
                  <label className="qb-check-row" style={{ marginBottom: 8 }}>
                    <input
                      type="checkbox"
                      checked={batch.totalsGeneral}
                      onChange={(e) =>
                        updateBatch((b) => ({ ...b, totalsGeneral: e.target.checked }))
                      }
                    />
                    <span>Общие итоги (ОБЩИЕ)</span>
                  </label>
                  {batch.totalsBy.map((tb, idx) => (
                    <div key={idx} className="qb-row-inline">
                      <input
                        type="text"
                        list="qb-all-fields-datalist"
                        value={tb}
                        onChange={(e) =>
                          updateBatch((b) => ({
                            ...b,
                            totalsBy: b.totalsBy.map((x, i) => (i === idx ? e.target.value : x)),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="qb-mini-btn"
                        onClick={() =>
                          updateBatch((b) => ({
                            ...b,
                            totalsBy: b.totalsBy.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 9: ПАКЕТ ЗАПРОСОВ */}
          {activeTab === 'batch' && (
            <div className="qb-pane">
              <div className="qb-pane-toolbar">
                <button
                  type="button"
                  className="btn-secondary-xs"
                  onClick={() => {
                    const nb = createEmptyBatch();
                    setDoc((prev) => ({ batches: [...prev.batches, nb] }));
                    setActiveBatchIdx(doc.batches.length);
                  }}
                >
                  <Plus size={12} /> Добавить запрос в пакет
                </button>
                <button
                  type="button"
                  className="btn-secondary-xs"
                  onClick={() => {
                    const nb = createEmptyBatch();
                    nb.batchType = 'DROP_TEMP';
                    nb.dropTableName = previousTempTables[0]?.name || 'ВТ_Таблица1';
                    setDoc((prev) => ({ batches: [...prev.batches, nb] }));
                    setActiveBatchIdx(doc.batches.length);
                  }}
                >
                  <Trash2 size={12} /> Добавить УНИЧТОЖИТЬ
                </button>
              </div>
              <div className="qb-batch-list">
                {doc.batches.map((b, idx) => (
                  <div
                    key={b.id}
                    className={`qb-batch-card ${idx === activeBatchIdx ? 'active' : ''}`}
                    onClick={() => setActiveBatchIdx(idx)}
                  >
                    <div className="qb-batch-card-title">
                      <b>Запрос {idx + 1}</b>
                      {b.batchType === 'DROP_TEMP' ? (
                        <span className="qb-param-badge">УНИЧТОЖИТЬ {b.dropTableName}</span>
                      ) : b.tempTableName ? (
                        <span className="qb-param-badge">ПОМЕСТИТЬ {b.tempTableName}</span>
                      ) : (
                        <span className="qb-muted">
                          Таблиц: {b.tables.length}, полей: {b.fields.length}
                        </span>
                      )}
                    </div>
                    {doc.batches.length > 1 && (
                      <button
                        type="button"
                        className="qb-mini-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDoc((prev) => ({
                            batches: prev.batches.filter((_, i) => i !== idx),
                          }));
                          setActiveBatchIdx((cur) => Math.max(0, Math.min(cur, doc.batches.length - 2)));
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Query Text Overlay ("Запрос" button) */}
          {showQueryTextOverlay && (
            <div className="qb-query-overlay">
              <div className="qb-query-overlay-head">
                <span>Текст запроса 1С</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn-secondary-xs"
                    onClick={handleApplyManualQuery}
                    title="Разобрать отредактированный текст и обновить вкладки конструктора"
                  >
                    Применить в конструктор
                  </button>
                  <button
                    type="button"
                    className="btn-secondary-xs"
                    onClick={() => setShowQueryTextOverlay(false)}
                  >
                    Скрыть
                  </button>
                </div>
              </div>
              <textarea
                className="qb-query-textarea"
                value={manualQueryText}
                onChange={(e) => setManualQueryText(e.target.value)}
                spellCheck={false}
              />
            </div>
          )}
        </div>

        {/* Shared datalist for field autocompletion */}
        <datalist id="qb-all-fields-datalist">
          {allTableFieldPaths.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>

        {/* Bottom Footer (classic 1C layout: "Запрос" on left, "ОК" / "Отмена" on right) */}
        <div className="modal-footer qb-footer">
          <button
            type="button"
            className="btn-secondary-sm"
            onClick={() =>
              showQueryTextOverlay ? setShowQueryTextOverlay(false) : handleOpenQueryPreview()
            }
          >
            <Code2 size={13} /> Запрос
          </button>
          <div style={{ flex: 1 }} />
          <button type="button" className="btn-primary-sm" onClick={handleOk}>
            ОК
          </button>
          <button type="button" className="btn-secondary-sm" onClick={onClose}>
            Отмена
          </button>
        </div>
      </div>
  );

  if (inline) return content;
  return <div className="modal-backdrop">{content}</div>;
};
