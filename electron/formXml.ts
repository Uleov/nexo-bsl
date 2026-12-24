import fsp from 'fs/promises';
import path from 'path';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import {
  FormAttributeNode,
  FormChoiceListItem,
  FormCommandNode,
  FormItemNode,
  FormModel,
  FormParameterNode,
} from './types';
import { format1CType } from './typeFormat';
import { buildOrderedXml, parseOrderedXml } from './xmlUtils';

type OrderedNode = Record<string, unknown> & {
  ':@'?: Record<string, string>;
  '#text'?: string | number | boolean;
};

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

function getTagName(node: OrderedNode): string | null {
  for (const key of Object.keys(node)) {
    if (key !== ':@' && key !== '#text' && key !== '?xml') {
      return key;
    }
  }
  return null;
}

function getChildren(node: OrderedNode, tag?: string): OrderedNode[] {
  const t = tag ?? getTagName(node);
  if (!t) return [];
  const val = node[t];
  return Array.isArray(val) ? (val as OrderedNode[]) : [];
}

function findChild(children: OrderedNode[], tag: string): OrderedNode | undefined {
  return children.find((c) => getTagName(c) === tag);
}

function getText(node: OrderedNode | undefined): string {
  if (!node) return '';
  const ch = getChildren(node);
  for (const c of ch) {
    if ('#text' in c && c['#text'] !== undefined) {
      return String(c['#text']);
    }
  }
  return '';
}

function extractV8RuText(node: OrderedNode | undefined): string {
  if (!node) return '';
  const items = getChildren(node).filter((c) => getTagName(c) === 'v8:item');
  for (const item of items) {
    const itemCh = getChildren(item, 'v8:item');
    const lang = getText(findChild(itemCh, 'v8:lang'));
    if (lang === 'ru') {
      return getText(findChild(itemCh, 'v8:content'));
    }
  }
  if (items.length > 0) {
    const itemCh = getChildren(items[0], 'v8:item');
    return getText(findChild(itemCh, 'v8:content'));
  }
  return getText(node);
}

function setV8RuText(parentChildren: OrderedNode[], tag: string, value: string): void {
  const existingIdx = parentChildren.findIndex((c) => getTagName(c) === tag);
  if (!value) {
    if (existingIdx !== -1) parentChildren.splice(existingIdx, 1);
    return;
  }
  const v8Node: OrderedNode = {
    [tag]: [
      {
        'v8:item': [
          { 'v8:lang': [{ '#text': 'ru' }] },
          { 'v8:content': [{ '#text': value }] },
        ],
      },
    ],
  };
  if (existingIdx !== -1) {
    const existing = parentChildren[existingIdx];
    const items = getChildren(existing, tag).filter((c) => getTagName(c) === 'v8:item');
    const ruItem = items.find((item) => getText(findChild(getChildren(item, 'v8:item'), 'v8:lang')) === 'ru');
    if (ruItem) {
      const ch = getChildren(ruItem, 'v8:item');
      const contentNode = findChild(ch, 'v8:content');
      if (contentNode) {
        contentNode['v8:content'] = [{ '#text': value }];
      } else {
        ch.push({ 'v8:content': [{ '#text': value }] });
      }
      return;
    }
    parentChildren[existingIdx] = v8Node;
  } else {
    parentChildren.unshift(v8Node);
  }
}

function setSimpleTag(parentChildren: OrderedNode[], tag: string, value: string | undefined): void {
  const idx = parentChildren.findIndex((c) => getTagName(c) === tag);
  if (value === undefined || value === '') {
    if (idx !== -1) parentChildren.splice(idx, 1);
    return;
  }
  const node: OrderedNode = { [tag]: [{ '#text': value }] };
  if (idx !== -1) {
    parentChildren[idx] = node;
  } else {
    parentChildren.push(node);
  }
}

function parseEvents(eventsNode: OrderedNode | undefined): { name: string; handler: string; callType?: string }[] {
  if (!eventsNode) return [];
  const res: { name: string; handler: string; callType?: string }[] = [];
  for (const c of getChildren(eventsNode, 'Events')) {
    if (getTagName(c) === 'Event') {
      const name = c[':@']?.['@_name'] ?? '';
      const callType = c[':@']?.['@_callType'];
      const handler = getText(c);
      if (name) res.push(callType ? { name, handler, callType } : { name, handler });
    }
  }
  return res;
}

function writeEvents(
  parentChildren: OrderedNode[],
  events: { name: string; handler: string; callType?: string }[]
): void {
  const idx = parentChildren.findIndex((c) => getTagName(c) === 'Events');
  const valid = events.filter((e) => e.name && e.handler);
  if (valid.length === 0) {
    if (idx !== -1) parentChildren.splice(idx, 1);
    return;
  }
  const node: OrderedNode = {
    Events: valid.map((e) => {
      const attrs: Record<string, string> = { '@_name': e.name };
      if (e.callType) attrs['@_callType'] = e.callType;
      return {
        Event: [{ '#text': e.handler }],
        ':@': attrs,
      };
    }),
  };
  if (idx !== -1) parentChildren[idx] = node;
  else parentChildren.push(node);
}

const SKIP_ITEM_CHILD_TAGS = new Set([
  'ContextMenu',
  'ExtendedTooltip',
  'Title',
  'ToolTip',
  'Events',
  'Type',
  'Picture',
  'TitleFont',
  'Font',
  'TextColor',
  'BackColor',
  'BorderColor',
]);

const ITEM_V8RU_PROPS = new Set<string>([
  'ToolTip',
  'EditWarning',
  'InputHint',
]);

const ITEM_BOOL_PROPS = new Set<string>([
  'DefaultItem',
  'ListChoiceMode',
  'ChooseType',
  'TextEdit',
  'AutoCellWidth',
  'AutoMaxWidth',
  'AutoMaxHeight',
  'Hyperlink',
  'ShowTitle',
  'DefaultButton',
  'Autofill',
]);

const ITEM_SIMPLE_PROPS: string[] = [
  'SkipOnInput',
  'DefaultItem',
  'DisplayImportance',
  'MainServerUnavailabilityBehavior',
  'Mask',
  'PasswordMode',
  'MultiLine',
  'ExtendedEdit',
  'WarningOnEditRepresentation',
  'Shortcut',
  'DropListButton',
  'ChoiceListButton',
  'ChoiceButton',
  'ClearButton',
  'SpinButton',
  'OpenButton',
  'CreateButton',
  'ChoiceButtonRepresentation',
  'ListChoiceMode',
  'ChooseType',
  'IncompleteChoiceMode',
  'TextEdit',
  'EditTextUpdate',
  'AutoCellWidth',
  'AutoMarkIncomplete',
  'AutoChoiceIncomplete',
  'ChoiceFoldersAndItems',
  'QuickChoice',
  'ChoiceHistoryOnInput',
  'AutoClearButton',
  'AutoOpenButton',
  'AutoCorrectionOnTextInput',
  'SpellCheckingOnTextInput',
  'AutoCapitalizationOnTextInput',
  'SpecialTextInputMode',
  'AutoFillHint',
  'ToolTipRepresentation',
  'TitleTextColor',
  'TitleFont',
  'ChoiceButtonPicture',
  'BackColor',
  'TextColor',
  'BorderColor',
  'Font',
  'GroupHorizontalAlign',
  'GroupVerticalAlign',
  'HorizontalAlign',
  'Height',
  'AutoMaxWidth',
  'AutoMaxHeight',
  'HeightControlVariant',
  'ChoiceListHeight',
  'DropListWidth',
  'HorizontalStretch',
  'VerticalStretch',
  'TitleHeight',
  'Hyperlink',
  'Format',
  'EditFormat',
  'HorizontalAlignInGroup',
  'VerticalAlignInGroup',
];

function parseFormItemRawProps(ch: OrderedNode[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const tag of ITEM_V8RU_PROPS) {
    const n = findChild(ch, tag);
    if (n) {
      const txt = extractV8RuText(n);
      if (txt) out[tag] = txt;
    }
  }
  for (const tag of ITEM_SIMPLE_PROPS) {
    const n = findChild(ch, tag);
    if (!n) continue;
    const txt = getText(n).trim();
    if (ITEM_BOOL_PROPS.has(tag)) {
      if (txt === 'true' || txt === 'false') out[tag] = txt === 'true';
    } else if (txt) {
      out[tag] = txt;
    }
  }
  return out;
}

function syncFormItemRawProps(ch: OrderedNode[], rawProps: Record<string, string | boolean> | undefined): void {
  if (!rawProps) return;
  for (const tag of ITEM_V8RU_PROPS) {
    if (!(tag in rawProps)) continue;
    const val = String(rawProps[tag] ?? '');
    if (val || findChild(ch, tag)) {
      setV8RuText(ch, tag, val);
    }
  }
  for (const tag of ITEM_SIMPLE_PROPS) {
    if (!(tag in rawProps)) continue;
    const val = rawProps[tag];
    if (typeof val === 'boolean') {
      setSimpleTag(ch, tag, String(val));
    } else if (typeof val === 'string') {
      if (val || findChild(ch, tag)) {
        setSimpleTag(ch, tag, val || undefined);
      }
    }
  }
}

function parseChoiceList(choiceListNode: OrderedNode | undefined): FormChoiceListItem[] | undefined {
  if (!choiceListNode) return undefined;
  const items: FormChoiceListItem[] = [];
  for (const child of getChildren(choiceListNode, 'ChoiceList')) {
    const cTag = getTagName(child);
    if (cTag !== 'xr:Item' && cTag !== 'Item') continue;
    const itemCh = getChildren(child, cTag);
    const xrValNode = findChild(itemCh, 'xr:Value') || findChild(itemCh, 'Value');
    const xrPresNode = findChild(itemCh, 'xr:Presentation') || findChild(itemCh, 'Presentation');
    let presentation = extractV8RuText(xrPresNode) || getText(xrPresNode).trim();
    let value = '';
    let valueType: string | undefined;

    if (xrValNode) {
      const xrValTag = getTagName(xrValNode) || 'xr:Value';
      const xsiType = xrValNode[':@']?.['@_xsi:type'];
      const valChildren = getChildren(xrValNode, xrValTag);
      const innerPres = findChild(valChildren, 'Presentation');
      const innerVal = findChild(valChildren, 'Value');
      if (xsiType === 'FormChoiceListDesTimeValue' || innerPres || innerVal) {
        const innerPresText = extractV8RuText(innerPres) || getText(innerPres).trim();
        if (innerPresText) presentation = innerPresText;
        if (innerVal) {
          value = getText(innerVal).trim();
          valueType = innerVal[':@']?.['@_xsi:type'] || undefined;
        }
      } else {
        value = getText(xrValNode).trim();
        valueType = xsiType || undefined;
      }
    }

    if (presentation || value) {
      items.push({
        presentation: presentation || value,
        value: value || presentation,
        valueType,
      });
    }
  }
  return items.length > 0 ? items : undefined;
}

function syncChoiceList(ch: OrderedNode[], choiceList: FormChoiceListItem[] | undefined): void {
  if (choiceList === undefined) return;
  const idx = ch.findIndex((c) => getTagName(c) === 'ChoiceList');
  if (choiceList.length === 0) {
    if (idx >= 0) ch.splice(idx, 1);
    return;
  }
  const builtItems: OrderedNode[] = choiceList.map((entry) => {
    const valType = entry.valueType || 'xs:string';
    const desTimeChildren: OrderedNode[] = [];
    if (entry.presentation) {
      desTimeChildren.push({
        Presentation: [
          {
            'v8:item': [
              { 'v8:lang': [{ '#text': 'ru' }] },
              { 'v8:content': [{ '#text': entry.presentation }] },
            ],
          },
        ],
      });
    }
    desTimeChildren.push({
      Value: entry.value ? [{ '#text': entry.value }] : [],
      ':@': { '@_xsi:type': valType },
    });
    return {
      'xr:Item': [
        { 'xr:Presentation': [] },
        { 'xr:CheckState': [{ '#text': '0' }] },
        {
          'xr:Value': desTimeChildren,
          ':@': { '@_xsi:type': 'FormChoiceListDesTimeValue' },
        },
      ],
    };
  });
  const choiceListNode: OrderedNode = { ChoiceList: builtItems };
  if (idx >= 0) {
    ch[idx] = choiceListNode;
  } else {
    ch.push(choiceListNode);
  }
}

function parseFormItem(node: OrderedNode, uidPrefix: string): FormItemNode | null {
  const tag = getTagName(node);
  if (!tag || SKIP_ITEM_CHILD_TAGS.has(tag)) return null;
  const attrs = node[':@'] ?? {};
  const name = attrs['@_name'] ?? '';
  const id = attrs['@_id'] ?? '';
  const ch = getChildren(node, tag);

  const title = extractV8RuText(findChild(ch, 'Title'));
  const dataPath = getText(findChild(ch, 'DataPath'));
  const commandName = getText(findChild(ch, 'CommandName'));
  const representation = getText(findChild(ch, 'Representation'));
  const groupDirection = getText(findChild(ch, 'Group'));
  const showTitleText = getText(findChild(ch, 'ShowTitle'));
  const defaultButtonText = getText(findChild(ch, 'DefaultButton'));
  const autofillText = getText(findChild(ch, 'Autofill'));
  const picNode = findChild(ch, 'Picture');
  const pictureRef = picNode ? getText(findChild(getChildren(picNode, 'Picture'), 'xr:Ref')) || undefined : undefined;
  const autoMarkText = getText(findChild(ch, 'AutoMarkIncomplete'));
  const clearBtnText = getText(findChild(ch, 'ClearButton'));
  const spinBtnText = getText(findChild(ch, 'SpinButton'));
  const behavior = getText(findChild(ch, 'Behavior')) || undefined;
  const locationInCommandBar = getText(findChild(ch, 'LocationInCommandBar')) || undefined;
  const pagesRepresentation = getText(findChild(ch, 'PagesRepresentation')) || undefined;
  const maxWidth = getText(findChild(ch, 'MaxWidth')) || undefined;
  const width = getText(findChild(ch, 'Width')) || undefined;
  const titleLocation = getText(findChild(ch, 'TitleLocation')) || undefined;
  const roText = getText(findChild(ch, 'ReadOnly'));
  const visText = getText(findChild(ch, 'Visible'));
  const enText = getText(findChild(ch, 'Enabled'));

  const childItemsNode = findChild(ch, 'ChildItems');
  const children: FormItemNode[] = [];
  if (childItemsNode) {
    const rawChildren = getChildren(childItemsNode, 'ChildItems');
    rawChildren.forEach((rc, i) => {
      const parsed = parseFormItem(rc, `${uidPrefix}.${i}`);
      if (parsed) children.push(parsed);
    });
  }

  return {
    uid: `${uidPrefix}_${tag}_${id || name}`,
    tag,
    name,
    id,
    title,
    dataPath,
    commandName,
    representation,
    groupDirection,
    showTitle: showTitleText ? showTitleText === 'true' : undefined,
    defaultButton: defaultButtonText ? defaultButtonText === 'true' : undefined,
    autofill: autofillText ? autofillText === 'true' : undefined,
    pictureRef,
    autoMarkIncomplete: autoMarkText ? autoMarkText === 'true' : undefined,
    clearButton: clearBtnText ? clearBtnText === 'true' : undefined,
    spinButton: spinBtnText ? spinBtnText === 'true' : undefined,
    behavior,
    locationInCommandBar,
    pagesRepresentation,
    maxWidth,
    width,
    titleLocation,
    readOnly: roText ? roText === 'true' : undefined,
    visible: visText ? visText === 'true' : undefined,
    enabled: enText ? enText === 'true' : undefined,
    choiceList: parseChoiceList(findChild(ch, 'ChoiceList')),
    rawProps: parseFormItemRawProps(ch),
    events: parseEvents(findChild(ch, 'Events')),
    children,
  };
}

function parseTypes(typeNode: OrderedNode | undefined): string[] {
  if (!typeNode) return [];
  return getChildren(typeNode, 'Type')
    .filter((c) => getTagName(c) === 'v8:Type')
    .map((c) => getText(c))
    .filter(Boolean);
}

async function exists(p: string): Promise<boolean> {
  try {
    await fsp.access(p);
    return true;
  } catch {
    return false;
  }
}

function parseAttributesFromFormChildren(formChildren: OrderedNode[]): FormAttributeNode[] {
  const attributesNode = findChild(formChildren, 'Attributes');
  const attributes: FormAttributeNode[] = [];
  if (!attributesNode) return attributes;

  getChildren(attributesNode, 'Attributes').forEach((a, idx) => {
    if (getTagName(a) !== 'Attribute') return;
    const ch = getChildren(a, 'Attribute');
    const cols: FormAttributeNode['columns'] = [];
    const colsNode = findChild(ch, 'Columns');
    if (colsNode) {
      for (const colGroup of getChildren(colsNode, 'Columns')) {
        const gTag = getTagName(colGroup);
        if (gTag === 'Column') {
          const cCh = getChildren(colGroup, 'Column');
          const cTypes = parseTypes(findChild(cCh, 'Type'));
          cols.push({
            name: colGroup[':@']?.['@_name'] ?? '',
            id: colGroup[':@']?.['@_id'] ?? '',
            title: extractV8RuText(findChild(cCh, 'Title')),
            types: cTypes,
            typeDisplay: format1CType(cTypes),
          });
        } else if (gTag === 'AdditionalColumns') {
          const tableName = colGroup[':@']?.['@_table'] ?? '';
          for (const sub of getChildren(colGroup, 'AdditionalColumns')) {
            if (getTagName(sub) === 'Column') {
              const cCh = getChildren(sub, 'Column');
              const cTypes = parseTypes(findChild(cCh, 'Type'));
              cols.push({
                name: `${tableName}.${sub[':@']?.['@_name'] ?? ''}`,
                id: sub[':@']?.['@_id'] ?? '',
                title: extractV8RuText(findChild(cCh, 'Title')),
                types: cTypes,
                typeDisplay: format1CType(cTypes),
              });
            }
          }
        }
      }
    }
    const attrTypes = parseTypes(findChild(ch, 'Type'));
    const useAlwaysNode = findChild(ch, 'UseAlways');
    const useAlwaysFields = useAlwaysNode
      ? getChildren(useAlwaysNode, 'UseAlways')
          .filter((n) => getTagName(n) === 'Field')
          .map((n) => getText(n).trim())
          .filter(Boolean)
      : [];
    const useAlways = useAlwaysFields.length > 0;
    const settings = findChild(ch, 'Settings');
    const nodes = settings ? getChildren(settings) : [];
    const dynamicList = attrTypes.some(t => /(?:^|:)DynamicList$/i.test(t)) ? {
      query: getText(findChild(nodes, 'QueryText')),
      manual: getText(findChild(nodes, 'ManualQuery')) === 'true',
      mainTable: getText(findChild(nodes, 'MainTable')),
      fields: nodes.filter(n => getTagName(n) === 'Field').map(n => ({
        path: getText(getChildren(n).find(child => getTagName(child)?.split(':').pop() === 'dataPath')),
        field: getText(getChildren(n).find(child => getTagName(child)?.split(':').pop() === 'field')),
      })),
    } : undefined;
    attributes.push({
      dynamicList,
      uid: `attr_${idx}_${a[':@']?.['@_id'] ?? ''}`,
      name: a[':@']?.['@_name'] ?? '',
      id: a[':@']?.['@_id'] ?? '',
      title: extractV8RuText(findChild(ch, 'Title')),
      types: attrTypes,
      typeDisplay: format1CType(attrTypes),
      mainAttribute: getText(findChild(ch, 'MainAttribute')) === 'true',
      useAlways,
      useAlwaysFields,
      savedData: getText(findChild(ch, 'SavedData')) === 'true',
      columns: cols,
    });
  });
  return attributes;
}

function parseCommandsFromFormChildren(formChildren: OrderedNode[]): FormCommandNode[] {
  const commandsNode = findChild(formChildren, 'Commands');
  const commands: FormCommandNode[] = [];
  if (!commandsNode) return commands;

  getChildren(commandsNode, 'Commands').forEach((c, idx) => {
    if (getTagName(c) !== 'Command') return;
    const ch = getChildren(c, 'Command');
    const picNode = findChild(ch, 'Picture');
    const pictureRef = picNode ? getText(findChild(getChildren(picNode, 'Picture'), 'xr:Ref')) || undefined : undefined;
    commands.push({
      uid: `cmd_${idx}_${c[':@']?.['@_id'] ?? ''}`,
      name: c[':@']?.['@_name'] ?? '',
      id: c[':@']?.['@_id'] ?? '',
      title: extractV8RuText(findChild(ch, 'Title')),
      toolTip: extractV8RuText(findChild(ch, 'ToolTip')),
      action: getText(findChild(ch, 'Action')),
      pictureRef,
      modifiesSavedData: getText(findChild(ch, 'ModifiesSavedData')) === 'true',
    });
  });
  return commands;
}

function parseParametersFromFormChildren(formChildren: OrderedNode[]): FormParameterNode[] {
  const paramsNode = findChild(formChildren, 'Parameters');
  const parameters: FormParameterNode[] = [];
  if (!paramsNode) return parameters;

  getChildren(paramsNode, 'Parameters').forEach((p, idx) => {
    if (getTagName(p) !== 'Parameter') return;
    const ch = getChildren(p, 'Parameter');
    const pTypes = parseTypes(findChild(ch, 'Type'));
    parameters.push({
      uid: `param_${idx}_${p[':@']?.['@_name'] ?? ''}`,
      name: p[':@']?.['@_name'] ?? '',
      types: pTypes,
      typeDisplay: format1CType(pTypes),
      keyParameter: getText(findChild(ch, 'KeyParameter')) === 'true',
    });
  });
  return parameters;
}

function collectItemsMap(items: FormItemNode[], map: Map<string, FormItemNode>): void {
  for (const it of items) {
    if (it.name) map.set(it.name, it);
    collectItemsMap(it.children, map);
  }
}

function enrichItemsFromBase(items: FormItemNode[], baseMap: Map<string, FormItemNode>): void {
  for (const it of items) {
    const base = baseMap.get(it.name);
    if (base) {
      const inh: { title?: string; dataPath?: string; commandName?: string } = {};
      if (!it.title && base.title) {
        it.title = base.title;
        inh.title = base.title;
      }
      if ((!it.dataPath || it.dataPath === '0') && base.dataPath) {
        it.dataPath = base.dataPath;
        inh.dataPath = base.dataPath;
      }
      if ((!it.commandName || it.commandName === '0') && base.commandName) {
        it.commandName = base.commandName;
        inh.commandName = base.commandName;
      }
      if (Object.keys(inh).length > 0) {
        it.inheritedProps = inh;
      }
      if (it.defaultButton === undefined && base.defaultButton !== undefined) it.defaultButton = base.defaultButton;
      if (!it.pictureRef && base.pictureRef) it.pictureRef = base.pictureRef;
      if (it.autofill === undefined && base.autofill !== undefined) it.autofill = base.autofill;
      if (it.clearButton === undefined && base.clearButton !== undefined) it.clearButton = base.clearButton;
      if (it.spinButton === undefined && base.spinButton !== undefined) it.spinButton = base.spinButton;
      if (it.autoMarkIncomplete === undefined && base.autoMarkIncomplete !== undefined)
        it.autoMarkIncomplete = base.autoMarkIncomplete;
      if (!it.behavior && base.behavior) it.behavior = base.behavior;
      if (!it.maxWidth && base.maxWidth) it.maxWidth = base.maxWidth;
      if (!it.pagesRepresentation && base.pagesRepresentation) it.pagesRepresentation = base.pagesRepresentation;
      if (!it.locationInCommandBar && base.locationInCommandBar) it.locationInCommandBar = base.locationInCommandBar;
    }
    enrichItemsFromBase(it.children, baseMap);
  }
}

async function resolveBaseFormXmlPath(formXmlPath: string, baseSourcePath?: string): Promise<string | null> {
  // formXmlPath: <sourceRoot>\<Category>\<ObjName>\Forms\<FormName>\Ext\Form.xml
  const norm = path.normalize(formXmlPath);
  const parts = norm.split(path.sep);
  const formsIdx = parts.lastIndexOf('Forms');
  if (formsIdx >= 2) {
    const relFromSource = parts.slice(formsIdx - 2).join(path.sep);
    if (baseSourcePath) {
      const cand = path.join(baseSourcePath, relFromSource);
      if (cand !== norm && (await exists(cand))) return cand;
    }
    // Fallback: try sibling 'src' folder
    const sourceRoot = parts.slice(0, formsIdx - 2).join(path.sep);
    const parentRoot = path.dirname(sourceRoot);
    const srcCand = path.join(parentRoot, 'src', relFromSource);
    if (srcCand !== norm && (await exists(srcCand))) return srcCand;
  }
  return null;
}

async function loadObjectAttributesForMainAttr(
  formXmlPath: string,
  baseSourcePath?: string
): Promise<{
  columns: FormAttributeNode['columns'];
  objectSynonyms: Record<string, string>;
  objectTypes: Record<string, string[]>;
  objectMetaXml?: string;
}> {
  const norm = path.normalize(formXmlPath);
  const parts = norm.split(path.sep);
  const formsIdx = parts.lastIndexOf('Forms');
  if (formsIdx < 2) return { columns: [], objectSynonyms: {}, objectTypes: {} };
  const cat = parts[formsIdx - 2];
  const objName = parts[formsIdx - 1];
  const sourceRoot = parts.slice(0, formsIdx - 2).join(path.sep);
  const candidates = [path.join(sourceRoot, cat, `${objName}.xml`)];
  if (baseSourcePath) candidates.unshift(path.join(baseSourcePath, cat, `${objName}.xml`));
  else candidates.unshift(path.join(path.dirname(sourceRoot), 'src', cat, `${objName}.xml`));

  const seen = new Set<string>();
  let objectMetaXml: string | undefined;
  const cols: FormAttributeNode['columns'] = [];
  const objectSynonyms: Record<string, string> = {
    Parent: 'Группа',
    Code: 'Код',
    Description: 'Наименование',
    Number: 'Номер',
    Date: 'Дата',
    Ref: 'Ссылка',
    LineNumber: 'N',
  };
  const objectTypes: Record<string, string[]> = {
    Code: ['xs:string'],
    Description: ['xs:string'],
    Number: ['xs:string'],
    Date: ['xs:dateTime'],
  };

  for (const xmlFile of candidates) {
    if (!(await exists(xmlFile))) continue;
    try {
      const raw = await fsp.readFile(xmlFile, 'utf8');
      if (!objectMetaXml) objectMetaXml = raw;
      const ast = parseOrderedXml(orderedParser, raw) as OrderedNode[];
      const mdo = ast.find((n) => getTagName(n) === 'MetaDataObject');
      const objNode = mdo
        ? getChildren(mdo, 'MetaDataObject').find((n) => {
            const t = getTagName(n);
            return t && t !== 'InternalInfo';
          })
        : undefined;
      const co = objNode ? findChild(getChildren(objNode), 'ChildObjects') : undefined;
      if (!co) continue;
      for (const child of getChildren(co, 'ChildObjects')) {
        const t = getTagName(child);
        if (t === 'Attribute') {
          const props = findChild(getChildren(child, 'Attribute'), 'Properties');
          const pCh = props ? getChildren(props, 'Properties') : [];
          const n = getText(findChild(pCh, 'Name'));
          if (!n) continue;
          const syn = extractV8RuText(findChild(pCh, 'Synonym')) || n;
          const types = parseTypes(findChild(pCh, 'Type'));
          objectSynonyms[n] = syn;
          objectTypes[n] = types;
          if (!seen.has(n)) {
            seen.add(n);
            cols.push({ name: n, id: '', title: syn, types, typeDisplay: format1CType(types) });
          }
        } else if (t === 'TabularSection') {
          const tsCh = getChildren(child, 'TabularSection');
          const props = findChild(tsCh, 'Properties');
          const pCh = props ? getChildren(props, 'Properties') : [];
          const tsName = getText(findChild(pCh, 'Name'));
          if (!tsName) continue;
          const tsSyn = extractV8RuText(findChild(pCh, 'Synonym')) || tsName;
          objectSynonyms[tsName] = tsSyn;
          objectSynonyms[`${tsName}.LineNumber`] = 'N';
          if (!seen.has(tsName)) {
            seen.add(tsName);
            cols.push({
              name: tsName,
              id: '',
              title: tsSyn,
              types: ['ТаблицаЧасти'],
              typeDisplay: 'ТабличнаяЧасть',
            });
          }
          const tsCo = findChild(tsCh, 'ChildObjects');
          if (tsCo) {
            for (const ta of getChildren(tsCo, 'ChildObjects')) {
              if (getTagName(ta) !== 'Attribute') continue;
              const taProps = findChild(getChildren(ta, 'Attribute'), 'Properties');
              const taCh = taProps ? getChildren(taProps, 'Properties') : [];
              const taName = getText(findChild(taCh, 'Name'));
              if (!taName) continue;
              const taSyn = extractV8RuText(findChild(taCh, 'Synonym')) || taName;
              const taTypes = parseTypes(findChild(taCh, 'Type'));
              objectSynonyms[`${tsName}.${taName}`] = taSyn;
              objectTypes[`${tsName}.${taName}`] = taTypes;
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }
  return { columns: cols, objectSynonyms, objectTypes, objectMetaXml };
}

const FORM_BOOL_PROPS = new Set([
  'AutoTitle',
  'Enabled',
  'Customizable',
  'AutoFillCheck',
  'AutoURL',
  'ShowTitle',
  'ShowCloseButton',
  'SaveWindowSettings',
]);

const FORM_SIMPLE_PROPS = [
  'AutoTitle',
  'Enabled',
  'Customizable',
  'Group',
  'CommandBarLocation',
  'WindowOpeningMode',
  'EnterKeyBehavior',
  'AutoFillCheck',
  'AutoURL',
  'VerticalAlignInGroup',
  'HorizontalAlignInGroup',
  'ShowTitle',
  'ShowCloseButton',
  'ConversationsRepresentation',
  'AutoSaveDataInSettings',
  'SaveDataInSettings',
  'SaveWindowSettings',
  'ScalingMode',
  'HorizontalSpacing',
  'VerticalSpacing',
  'Width',
  'Height',
  'VerticalScroll',
];

function parseFormRootProps(formChildren: OrderedNode[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  const titleNode = findChild(formChildren, 'Title');
  if (titleNode) {
    out.Title = extractV8RuText(titleNode);
  }
  for (const tag of FORM_SIMPLE_PROPS) {
    const n = findChild(formChildren, tag);
    if (!n) continue;
    const txt = getText(n).trim();
    if (FORM_BOOL_PROPS.has(tag)) {
      out[tag] = txt === 'true';
    } else if (txt) {
      out[tag] = txt;
    }
  }
  return out;
}

export async function loadFormModel(
  formXmlPath: string,
  modulePath: string,
  baseSourcePath?: string
): Promise<FormModel> {
  const rawXml = await fsp.readFile(formXmlPath, 'utf8');
  const ast = parseOrderedXml(orderedParser, rawXml) as OrderedNode[];
  const formNode = ast.find((n) => getTagName(n) === 'Form');
  const formChildren = formNode ? getChildren(formNode, 'Form') : [];

  const formProps = parseFormRootProps(formChildren);
  const events = parseEvents(findChild(formChildren, 'Events'));
  const acbNode = findChild(formChildren, 'AutoCommandBar');
  const autoCommandBar = acbNode ? parseFormItem(acbNode, 'acb') : null;

  const childItemsNode = findChild(formChildren, 'ChildItems');
  const childItems: FormItemNode[] = [];
  if (childItemsNode) {
    getChildren(childItemsNode, 'ChildItems').forEach((c, idx) => {
      const parsed = parseFormItem(c, `item_${idx}`);
      if (parsed) childItems.push(parsed);
    });
  }

  let attributes = parseAttributesFromFormChildren(formChildren);
  let commands = parseCommandsFromFormChildren(formChildren);
  let parameters = parseParametersFromFormChildren(formChildren);

  // If this is an extension form (or BaseForm exists), merge attributes, commands, params, and item titles/paths from base Form.xml
  const hasBaseFormNode = Boolean(findChild(formChildren, 'BaseForm'));
  let baseFormXml: string | undefined;
  if (hasBaseFormNode || attributes.length === 0) {
    const baseXmlPath = await resolveBaseFormXmlPath(formXmlPath, baseSourcePath);
    if (baseXmlPath) {
      try {
        const baseRaw = await fsp.readFile(baseXmlPath, 'utf8');
        baseFormXml = baseRaw;
        const baseAst = parseOrderedXml(orderedParser, baseRaw) as OrderedNode[];
        const baseForm = baseAst.find((n) => getTagName(n) === 'Form');
        const baseCh = baseForm ? getChildren(baseForm, 'Form') : [];

        const baseAttrs = parseAttributesFromFormChildren(baseCh).map((a) => ({ ...a, fromBase: true }));
        const existingAttrNames = new Set(attributes.map((a) => a.name));
        attributes = [...baseAttrs.filter((a) => !existingAttrNames.has(a.name)), ...attributes];

        const baseCmds = parseCommandsFromFormChildren(baseCh).map((c) => ({ ...c, fromBase: true }));
        const existingCmdNames = new Set(commands.map((c) => c.name));
        commands = [...baseCmds.filter((c) => !existingCmdNames.has(c.name)), ...commands];

        const baseParams = parseParametersFromFormChildren(baseCh).map((p) => ({ ...p, fromBase: true }));
        const existingParamNames = new Set(parameters.map((p) => p.name));
        parameters = [...baseParams.filter((p) => !existingParamNames.has(p.name)), ...parameters];

        const baseMap = new Map<string, FormItemNode>();
        const baseAcb = findChild(baseCh, 'AutoCommandBar');
        if (baseAcb) {
          const bAcbParsed = parseFormItem(baseAcb, 'bacb');
          if (bAcbParsed) collectItemsMap([bAcbParsed], baseMap);
        }
        const baseItemsNode = findChild(baseCh, 'ChildItems');
        if (baseItemsNode) {
          const bItems: FormItemNode[] = [];
          getChildren(baseItemsNode, 'ChildItems').forEach((c, idx) => {
            const p = parseFormItem(c, `bi_${idx}`);
            if (p) bItems.push(p);
          });
          collectItemsMap(bItems, baseMap);
        }
        if (autoCommandBar) enrichItemsFromBase([autoCommandBar], baseMap);
        enrichItemsFromBase(childItems, baseMap);
      } catch {
        // ignore base load error
      }
    }
  }

  // Enrich MainAttribute ("Объект") with metadata object attributes & tabular sections
  const objMeta = await loadObjectAttributesForMainAttr(formXmlPath, baseSourcePath);
  const mainAttr = attributes.find((a) => a.mainAttribute);
  if (mainAttr && objMeta.columns.length > 0) {
    const existingColNames = new Set(mainAttr.columns.map((c) => c.name));
    mainAttr.columns = [
      ...objMeta.columns.filter((c) => !existingColNames.has(c.name)),
      ...mainAttr.columns,
    ];
  }

  return {
    formXmlPath,
    modulePath,
    hasModule: await exists(modulePath),
    isExtensionForm: hasBaseFormNode,
    formProps,
    events,
    autoCommandBar,
    childItems,
    attributes,
    commands,
    parameters,
    objectSynonyms: objMeta.objectSynonyms,
    objectTypes: objMeta.objectTypes,
    objectMetaXml: objMeta.objectMetaXml,
    baseFormXml,
    rawXml,
  };
}

function buildNewFormItemNode(item: FormItemNode): OrderedNode {
  const ch: OrderedNode[] = [];
  if (item.dataPath) ch.push({ DataPath: [{ '#text': item.dataPath }] });
  if (item.commandName) ch.push({ CommandName: [{ '#text': item.commandName }] });
  if (item.title) setV8RuText(ch, 'Title', item.title);
  if (item.representation) ch.push({ Representation: [{ '#text': item.representation }] });
  if (item.groupDirection) ch.push({ Group: [{ '#text': item.groupDirection }] });
  if (item.width) ch.push({ Width: [{ '#text': item.width }] });
  if (item.titleLocation) ch.push({ TitleLocation: [{ '#text': item.titleLocation }] });
  if (item.readOnly !== undefined) ch.push({ ReadOnly: [{ '#text': String(item.readOnly) }] });
  if (item.visible !== undefined) ch.push({ Visible: [{ '#text': String(item.visible) }] });
  if (item.enabled !== undefined) ch.push({ Enabled: [{ '#text': String(item.enabled) }] });
  syncChoiceList(ch, item.choiceList);
  syncFormItemRawProps(ch, item.rawProps);

  if (item.tag !== 'UsualGroup' && item.tag !== 'Pages' && item.tag !== 'Page' && item.tag !== 'Button') {
    ch.push({
      ContextMenu: [],
      ':@': { '@_name': `${item.name}КонтекстноеМеню`, '@_id': `${item.id}01` },
    });
  }
  ch.push({
    ExtendedTooltip: [],
    ':@': { '@_name': `${item.name}РасширеннаяПодсказка`, '@_id': `${item.id}02` },
  });

  if (item.events.length > 0) {
    writeEvents(ch, item.events);
  }
  if (item.children.length > 0 || item.tag === 'UsualGroup' || item.tag === 'Pages' || item.tag === 'Page' || item.tag === 'Table') {
    ch.push({
      ChildItems: item.children.map((c) => buildNewFormItemNode(c)),
    });
  }

  return {
    [item.tag]: ch,
    ':@': { '@_name': item.name, '@_id': item.id },
  };
}

function syncFormItemNode(existing: OrderedNode | undefined, item: FormItemNode): OrderedNode {
  if (!existing || getTagName(existing) !== item.tag) {
    return buildNewFormItemNode(item);
  }
  existing[':@'] = { ...(existing[':@'] ?? {}), '@_name': item.name, '@_id': item.id };
  const ch = getChildren(existing, item.tag);

  const inh = item.inheritedProps;
  if ((!inh?.title || item.title !== inh.title) && (item.title || findChild(ch, 'Title'))) {
    setV8RuText(ch, 'Title', item.title);
  }
  if ((!inh?.dataPath || item.dataPath !== inh.dataPath) && (item.dataPath || findChild(ch, 'DataPath'))) {
    setSimpleTag(ch, 'DataPath', item.dataPath);
  }
  if (
    (!inh?.commandName || item.commandName !== inh.commandName) &&
    (item.commandName || findChild(ch, 'CommandName'))
  ) {
    setSimpleTag(ch, 'CommandName', item.commandName);
  }
  if (item.representation || findChild(ch, 'Representation')) setSimpleTag(ch, 'Representation', item.representation);
  if (item.groupDirection || findChild(ch, 'Group')) setSimpleTag(ch, 'Group', item.groupDirection);
  if (item.width !== undefined || findChild(ch, 'Width')) setSimpleTag(ch, 'Width', item.width);
  if (item.titleLocation !== undefined || findChild(ch, 'TitleLocation')) setSimpleTag(ch, 'TitleLocation', item.titleLocation);
  if (item.readOnly !== undefined || findChild(ch, 'ReadOnly')) {
    setSimpleTag(ch, 'ReadOnly', item.readOnly !== undefined ? String(item.readOnly) : undefined);
  }
  if (item.visible !== undefined || findChild(ch, 'Visible')) {
    setSimpleTag(ch, 'Visible', item.visible !== undefined ? String(item.visible) : undefined);
  }
  if (item.enabled !== undefined || findChild(ch, 'Enabled')) {
    setSimpleTag(ch, 'Enabled', item.enabled !== undefined ? String(item.enabled) : undefined);
  }
  syncChoiceList(ch, item.choiceList);
  syncFormItemRawProps(ch, item.rawProps);
  writeEvents(ch, item.events);

  const childItemsNode = findChild(ch, 'ChildItems');
  const existingChildrenMap = new Map<string, OrderedNode>();
  if (childItemsNode) {
    for (const ec of getChildren(childItemsNode, 'ChildItems')) {
      const eId = ec[':@']?.['@_id'] ?? '';
      const eName = ec[':@']?.['@_name'] ?? '';
      existingChildrenMap.set(`${eId}_${eName}`, ec);
    }
    childItemsNode.ChildItems = item.children.map((c) =>
      syncFormItemNode(existingChildrenMap.get(`${c.id}_${c.name}`), c)
    );
  } else if (item.children.length > 0) {
    ch.push({
      ChildItems: item.children.map((c) => buildNewFormItemNode(c)),
    });
  }

  return existing;
}

export async function serializeFormModel(model: FormModel): Promise<string> {
  const rawXml = model.rawXml || (await fsp.readFile(model.formXmlPath, 'utf8'));
  const ast = parseOrderedXml(orderedParser, rawXml) as OrderedNode[];
  const formNode = ast.find((n) => getTagName(n) === 'Form');
  if (!formNode) {
    throw new Error('Некорректный файл Form.xml: отсутствует корневой узел <Form>');
  }
  const formChildren = getChildren(formNode, 'Form');

  // Sync Form Root Properties
  if (model.formProps) {
    if ('Title' in model.formProps) {
      const titleVal = String(model.formProps.Title ?? '');
      if (titleVal || findChild(formChildren, 'Title')) {
        setV8RuText(formChildren, 'Title', titleVal);
      }
    }
    for (const tag of FORM_SIMPLE_PROPS) {
      if (!(tag in model.formProps)) continue;
      const val = model.formProps[tag];
      if (typeof val === 'boolean') {
        setSimpleTag(formChildren, tag, String(val));
      } else if (typeof val === 'string') {
        if (val || findChild(formChildren, tag)) {
          setSimpleTag(formChildren, tag, val || undefined);
        }
      }
    }
  }

  // Sync Form Events
  writeEvents(formChildren, model.events);

  // Sync AutoCommandBar
  if (model.autoCommandBar) {
    const acbIdx = formChildren.findIndex((c) => getTagName(c) === 'AutoCommandBar');
    if (acbIdx !== -1) {
      formChildren[acbIdx] = syncFormItemNode(formChildren[acbIdx], model.autoCommandBar);
    }
  }

  // Sync ChildItems
  const childItemsNode = findChild(formChildren, 'ChildItems');
  if (childItemsNode) {
    const existingMap = new Map<string, OrderedNode>();
    for (const ec of getChildren(childItemsNode, 'ChildItems')) {
      const eId = ec[':@']?.['@_id'] ?? '';
      const eName = ec[':@']?.['@_name'] ?? '';
      existingMap.set(`${eId}_${eName}`, ec);
    }
    childItemsNode.ChildItems = model.childItems.map((c) =>
      syncFormItemNode(existingMap.get(`${c.id}_${c.name}`), c)
    );
  } else {
    formChildren.push({
      ChildItems: model.childItems.map((c) => buildNewFormItemNode(c)),
    });
  }

  // Sync Attributes (never dump base-inherited attributes into extension Form.xml)
  const ownAttributes = model.attributes.filter((a) => !a.fromBase);
  let attrsNode = findChild(formChildren, 'Attributes');
  const existingAttrsMap = new Map<string, OrderedNode>();
  if (attrsNode) {
    for (const ea of getChildren(attrsNode, 'Attributes')) {
      if (getTagName(ea) === 'Attribute') {
        existingAttrsMap.set(`${ea[':@']?.['@_id'] ?? ''}_${ea[':@']?.['@_name'] ?? ''}`, ea);
      }
    }
  } else if (ownAttributes.length > 0) {
    attrsNode = { Attributes: [] };
    formChildren.push(attrsNode);
  }
  if (attrsNode) {
    attrsNode.Attributes = ownAttributes.map((attr) => {
    const existing = existingAttrsMap.get(`${attr.id}_${attr.name}`) ??
      (attr.dynamicList && attr.id ? [...existingAttrsMap.values()].find(n => n[':@']?.['@_id'] === attr.id) : undefined);
    if (existing) {
      existing[':@'] = { ...(existing[':@'] ?? {}), '@_name': attr.name, '@_id': attr.id };
      const ch = getChildren(existing, 'Attribute');
      if (attr.title || findChild(ch, 'Title')) setV8RuText(ch, 'Title', attr.title);
      setSimpleTag(ch, 'MainAttribute', attr.mainAttribute ? 'true' : undefined);
      setSimpleTag(ch, 'SavedData', attr.savedData ? 'true' : undefined);
      if (attr.dynamicList) {
        let settings = findChild(ch, 'Settings');
        if (!settings && attr.dynamicList.query) {
          settings = { Settings: [], ':@': { '@_xsi:type': 'DynamicList' } };
          ch.push(settings);
        }
        if (settings) {
          const nodes = getChildren(settings);
          const query = findChild(nodes, 'QueryText');
          if (attr.dynamicList.query !== getText(query)) {
            if (query) setSimpleTag(nodes, 'QueryText', attr.dynamicList.query);
            else {
              const start = nodes.findIndex(n => ['Field', 'MainTable'].includes(getTagName(n) ?? ''));
              nodes.splice(start < 0 ? nodes.length : start, 0, { QueryText: [{ '#text': attr.dynamicList.query }] });
            }
            if (!findChild(nodes, 'ManualQuery')) nodes.unshift({ ManualQuery: [] });
            setSimpleTag(nodes, 'ManualQuery', 'true');
          }
        }
      }
      if (attr.useAlwaysFields !== undefined) {
        const uaIdx = ch.findIndex((n) => getTagName(n) === 'UseAlways');
        if (attr.useAlwaysFields.length === 0) {
          if (uaIdx !== -1) ch.splice(uaIdx, 1);
        } else {
          const uaNode: OrderedNode = {
            UseAlways: attr.useAlwaysFields.map((f) => ({ Field: [{ '#text': f }] })),
          };
          if (uaIdx !== -1) ch[uaIdx] = uaNode;
          else ch.push(uaNode);
        }
      }
      return existing;
    }
    const ch: OrderedNode[] = [];
    if (attr.title) setV8RuText(ch, 'Title', attr.title);
    ch.push({
      Type: (attr.types.length > 0 ? attr.types : ['xs:string']).map((t) => ({
        'v8:Type': [{ '#text': t }],
      })),
    });
    if (attr.mainAttribute) ch.push({ MainAttribute: [{ '#text': 'true' }] });
    if (attr.savedData) ch.push({ SavedData: [{ '#text': 'true' }] });
      return {
        Attribute: ch,
        ':@': { '@_name': attr.name, '@_id': attr.id },
      };
    });
  }

  // Sync Commands (never dump base-inherited commands into extension Form.xml)
  const ownCommands = model.commands.filter((c) => !c.fromBase);
  let cmdsNode = findChild(formChildren, 'Commands');
  const existingCmdsMap = new Map<string, OrderedNode>();
  if (cmdsNode) {
    for (const ec of getChildren(cmdsNode, 'Commands')) {
      if (getTagName(ec) === 'Command') {
        existingCmdsMap.set(`${ec[':@']?.['@_id'] ?? ''}_${ec[':@']?.['@_name'] ?? ''}`, ec);
      }
    }
  } else if (ownCommands.length > 0) {
    cmdsNode = { Commands: [] };
    formChildren.push(cmdsNode);
  }
  if (cmdsNode) {
    cmdsNode.Commands = ownCommands.map((cmd) => {
    const existing = existingCmdsMap.get(`${cmd.id}_${cmd.name}`);
    if (existing) {
      existing[':@'] = { ...(existing[':@'] ?? {}), '@_name': cmd.name, '@_id': cmd.id };
      const ch = getChildren(existing, 'Command');
      if (cmd.title || findChild(ch, 'Title')) setV8RuText(ch, 'Title', cmd.title);
      if (cmd.toolTip || findChild(ch, 'ToolTip')) setV8RuText(ch, 'ToolTip', cmd.toolTip);
      setSimpleTag(ch, 'Action', cmd.action);
      setSimpleTag(ch, 'ModifiesSavedData', cmd.modifiesSavedData ? 'true' : undefined);
      return existing;
    }
    const ch: OrderedNode[] = [];
    if (cmd.title) setV8RuText(ch, 'Title', cmd.title);
    if (cmd.toolTip) setV8RuText(ch, 'ToolTip', cmd.toolTip);
    if (cmd.action) ch.push({ Action: [{ '#text': cmd.action }] });
    if (cmd.modifiesSavedData) ch.push({ ModifiesSavedData: [{ '#text': 'true' }] });
      return {
        Command: ch,
        ':@': { '@_name': cmd.name, '@_id': cmd.id },
      };
    });
  }

  const xmlOut = buildOrderedXml(orderedBuilder, ast);
  return xmlOut;
}

export async function saveFormModel(model: FormModel): Promise<string> {
  const xmlOut = await serializeFormModel(model);
  await fsp.writeFile(model.formXmlPath, xmlOut, 'utf8');
  return xmlOut;
}
