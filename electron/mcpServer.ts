import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import http from 'http';
import path from 'path';
import {
  indexSourceSet,
  loadObjectDetails,
  openProject,
  readTextFile,
  searchCodeInFolder,
  searchProjectSymbols,
  updateSymbolCacheForFile,
  writeTextFile,
} from './oneCParser';
import { analyzeBsl, applyNexoLintFix } from './nexoLint';
import { checkBslContent, lintBslFolder } from './bslLinter';
import { loadFormModel, saveFormModel } from './formXml';
import {
  addMetadataChild,
  borrowObjectToExtension,
  createExtension,
  createMetadataObject,
} from './metadataEditor';
import {
  collectPartialLoadPlan,
  exportExtensionToCfe,
  launchOneCEnterprise,
  loadPartialFilesToDb,
  runExtensionAction,
  runMainConfigAction,
} from './oneCRunner';
import { gitGetStatus } from './gitService';
import type { DebugSessionManager } from './debugSession';
import {
  FormAttributeNode,
  FormCommandNode,
  FormItemNode,
  FormModel,
  FormParameterNode,
  IndexedObject,
  McpServerStatus,
  McpSettings,
  McpUiCommand,
  McpUiCommandResult,
  McpUiSnapshot,
  MetadataCategoryKey,
  SourceSetInfo,
} from './types';

export const DEFAULT_MCP_PORT = 19450;

export const DEFAULT_MCP_SETTINGS: McpSettings = {
  enabled: true,
  port: DEFAULT_MCP_PORT,
  allowWrites: true,
  allowOneCActions: true,
};

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'] as const;
const MAX_BODY_BYTES = 16 * 1024 * 1024; // 16 MB

export interface McpRuntimeHooks {
  getAppVersion: () => string;
  getUserDataDir?: () => string;
  getUiSnapshot: () => McpUiSnapshot;
  runUiCommand: (
    type: McpUiCommand['type'],
    payload: Record<string, unknown>,
    timeoutMs?: number
  ) => Promise<McpUiCommandResult>;
  captureWindowPng?: () => Promise<{ base64: string; width: number; height: number } | null>;
  uiSnapshot?: (opts: { filter?: string; limit?: number }) => Promise<unknown>;
  uiClick?: (opts: {
    text?: string;
    selector?: string;
    x?: number;
    y?: number;
    index?: number;
    doubleClick?: boolean;
    rightClick?: boolean;
  }) => Promise<{ ok: boolean; clicked?: unknown; error?: string }>;
  uiType?: (opts: {
    text?: string;
    selector?: string;
    label?: string;
    placeholder?: string;
    clear?: boolean;
    key?: string;
  }) => Promise<{ ok: boolean; target?: unknown; error?: string }>;
  getDebugSession?: () => DebugSessionManager | null;
  onStatusChange?: (status: McpServerStatus) => void;
  onLog?: (level: 'INFO' | 'WARN' | 'ERROR', message: string) => void;
}

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

interface McpToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

interface McpToolContent {
  type: 'text' | 'image';
  text?: string;
  data?: string;
  mimeType?: string;
}

interface McpToolCallResult {
  content: McpToolContent[];
  isError?: boolean;
}

interface SseSession {
  id: string;
  res: http.ServerResponse;
  createdAt: number;
}

export function normalizeMcpSettings(raw?: Partial<McpSettings> | null): McpSettings {
  const envPort = Number(process.env.NEXO_MCP_PORT || 0);
  const rawPort = Number(raw?.port ?? (envPort > 0 ? envPort : DEFAULT_MCP_PORT));
  const port = Number.isInteger(rawPort) && rawPort >= 1024 && rawPort <= 65535 ? rawPort : DEFAULT_MCP_PORT;
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_MCP_SETTINGS.enabled,
    port,
    allowWrites: raw?.allowWrites !== undefined ? Boolean(raw.allowWrites) : DEFAULT_MCP_SETTINGS.allowWrites,
    allowOneCActions:
      raw?.allowOneCActions !== undefined ? Boolean(raw.allowOneCActions) : DEFAULT_MCP_SETTINGS.allowOneCActions,
  };
}

function textResult(data: unknown, isError = false): McpToolCallResult {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return {
    content: [{ type: 'text', text }],
    ...(isError ? { isError: true } : {}),
  };
}

function getNextFormId(model: FormModel): string {
  let maxId = 0;
  const scanItem = (node: FormItemNode | null | undefined) => {
    if (!node) return;
    const n = Number.parseInt(node.id, 10);
    if (Number.isFinite(n) && n > maxId) maxId = n;
    for (const ch of node.children || []) scanItem(ch);
  };
  scanItem(model.autoCommandBar);
  for (const ch of model.childItems) scanItem(ch);
  for (const a of model.attributes) {
    const n = Number.parseInt(a.id, 10);
    if (Number.isFinite(n) && n > maxId) maxId = n;
    for (const c of a.columns || []) {
      const cn = Number.parseInt(c.id, 10);
      if (Number.isFinite(cn) && cn > maxId) maxId = cn;
    }
  }
  for (const cmd of model.commands) {
    const n = Number.parseInt(cmd.id, 10);
    if (Number.isFinite(n) && n > maxId) maxId = n;
  }
  return String(maxId + 1);
}

function findFormItemByName(items: FormItemNode[], name: string): FormItemNode | null {
  const target = name.toLowerCase();
  for (const item of items) {
    if (item.name.toLowerCase() === target) return item;
    const nested = findFormItemByName(item.children || [], name);
    if (nested) return nested;
  }
  return null;
}

function removeFormItemByName(items: FormItemNode[], name: string): boolean {
  const target = name.toLowerCase();
  for (let i = 0; i < items.length; i++) {
    if (items[i].name.toLowerCase() === target) {
      items.splice(i, 1);
      return true;
    }
    if (items[i].children && removeFormItemByName(items[i].children, name)) {
      return true;
    }
  }
  return false;
}

function summarizeFormItem(node: FormItemNode): Record<string, unknown> {
  const out: Record<string, unknown> = {
    tag: node.tag,
    name: node.name,
    id: node.id,
  };
  if (node.title) out.title = node.title;
  if (node.dataPath) out.dataPath = node.dataPath;
  if (node.commandName) out.commandName = node.commandName;
  if (node.groupDirection) out.groupDirection = node.groupDirection;
  if (node.representation) out.representation = node.representation;
  if (node.visible === false) out.visible = false;
  if (node.enabled === false) out.enabled = false;
  if (node.readOnly === true) out.readOnly = true;
  if (node.events && node.events.length > 0) out.events = node.events;
  if (node.children && node.children.length > 0) {
    out.children = node.children.map(summarizeFormItem);
  }
  return out;
}

function isPathInsideDir(targetPath: string, dirPath: string): boolean {
  const rel = path.relative(path.resolve(dirPath), path.resolve(targetPath));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export const MCP_TOOLS: McpToolDef[] = [
  {
    name: 'nexo_get_workspace',
    description:
      'Get the live state of the open Nexo BSL IDE window: open 1C project root, source sets (configuration/extensions/epf/erf), open tabs, active tab, cursor position, git branch, dirty extensions, and redacted 1C settings.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_open_project',
    description: 'Open a 1C XML/BSL project directory live in the Nexo BSL IDE window.',
    inputSchema: {
      type: 'object',
      properties: {
        rootPath: {
          type: 'string',
          description: 'Absolute path to the 1C project folder (containing v8project.yaml, Configuration.xml, or src/).',
        },
      },
      required: ['rootPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_open_file',
    description:
      'Open a BSL module, Managed Form (Form.xml), or XML/text file live inside the Nexo BSL editor window, focusing the tab and optionally jumping to a line or switching form subview.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to the file (absolute or relative to the open project root).',
        },
        line: {
          type: 'number',
          description: 'Optional 1-based line number to scroll to in BSL/text modules.',
        },
        formSubView: {
          type: 'string',
          enum: ['design', 'module', 'xml'],
          description: 'For Form.xml tabs: switch subview to design (preview), module (BSL), or xml.',
        },
      },
      required: ['filePath'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_screenshot',
    description:
      'Capture a PNG screenshot of the live Nexo BSL IDE window (useful for visually inspecting the Taxi managed form preview, editor state, or diagnostics).',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_ui_snapshot',
    description:
      'Inspect the live Nexo BSL IDE interface DOM: returns visible interactive UI elements (buttons, menu items, tabs, inputs, checkboxes, selects, modals, tree items) with their text, title, selector, value/checked state, and coordinates. Use this before nexo_ui_click or nexo_ui_type to see what buttons/controls exist on screen.',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'Optional case-insensitive substring filter on element text, title, placeholder, or class.',
        },
        limit: {
          type: 'number',
          description: 'Maximum elements to return (default 120).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_ui_click',
    description:
      'Click any visible UI button, menu item, tab, checkbox, or tree node directly inside the live Nexo BSL window by visible text/title (e.g. "Настройки 1С", "Сохранить", "Файл"), CSS selector, or (x, y) pixel coordinates.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'Visible label, title, or aria-label of the button/element to click (case-insensitive).',
        },
        selector: {
          type: 'string',
          description: 'Optional CSS selector of the element to click (e.g. ".status-mcp-btn").',
        },
        x: {
          type: 'number',
          description: 'Optional X coordinate in viewport pixels for a direct mouse click.',
        },
        y: {
          type: 'number',
          description: 'Optional Y coordinate in viewport pixels for a direct mouse click.',
        },
        index: {
          type: 'number',
          description: '0-based match index when multiple elements match text/selector (default 0).',
        },
        doubleClick: {
          type: 'boolean',
          description: 'Perform a double-click instead of a single click.',
        },
        rightClick: {
          type: 'boolean',
          description: 'Open context menu (right-click) on the element.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_ui_type',
    description:
      'Type or set text in an input/textarea/select inside the live Nexo BSL window (by CSS selector, label, or placeholder) and/or press a key or keyboard shortcut (e.g. "Enter", "Escape", "Control+P", "Control+S").',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'Text value to set/type into the target input, textarea, or select.',
        },
        selector: {
          type: 'string',
          description: 'Optional CSS selector of the input/textarea/select.',
        },
        label: {
          type: 'string',
          description: 'Optional Russian/English field label text next to the input.',
        },
        placeholder: {
          type: 'string',
          description: 'Optional placeholder substring of the input.',
        },
        clear: {
          type: 'boolean',
          description: 'Replace existing input value (default true).',
        },
        key: {
          type: 'string',
          description: 'Optional key or shortcut to press after typing (e.g. "Enter", "Escape", "Control+P", "Control+S", "F5").',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_ui_panel',
    description:
      'Directly open or switch panels, modals, sidebars, or theme in the live Nexo BSL IDE window in one call (e.g. open Settings, MCP Settings, Debug Settings, Quick Search, Console, switch sidebar to Git/Search/Debug/Tree, switch light/dark theme, or close modals).',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'open-settings',
            'open-mcp-settings',
            'open-debug-settings',
            'open-quick-search',
            'open-symbol-search',
            'toggle-console',
            'open-console',
            'close-console',
            'switch-sidebar',
            'switch-right-tab',
            'switch-theme',
            'close-modals',
          ],
          description: 'UI panel/modal action to execute.',
        },
        sidebar: {
          type: 'string',
          enum: ['tree', 'codeSearch', 'git', 'debug'],
          description: 'For action="switch-sidebar": target left sidebar panel.',
        },
        rightTab: {
          type: 'string',
          enum: ['structure', 'properties', 'syntax'],
          description: 'For action="switch-right-tab": target right panel tab.',
        },
        consoleTab: {
          type: 'string',
          enum: ['problems', 'logs', 'search', 'debug'],
          description: 'For open-console / toggle-console: optional bottom console tab.',
        },
        theme: {
          type: 'string',
          enum: ['light', 'dark'],
          description: 'For action="switch-theme": target IDE theme.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_list_metadata',
    description:
      'List 1C metadata categories and objects in the open project (Catalogs, Documents, CommonModules, DataProcessors, Reports, Registers, Enums, etc.).',
    inputSchema: {
      type: 'object',
      properties: {
        sourceSet: {
          type: 'string',
          description: 'Optional source set name (e.g. main, extension name). If omitted, lists all source sets.',
        },
        category: {
          type: 'string',
          description: 'Optional metadata category key or Russian label substring (e.g. Catalogs, Documents, CommonModules, DataProcessors).',
        },
        filter: {
          type: 'string',
          description: 'Optional case-insensitive substring filter for object name or synonym.',
        },
        limit: {
          type: 'number',
          description: 'Maximum objects to return (default 200).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_get_object_details',
    description:
      'Get full details of a 1C metadata object: modules, forms (Form.xml + Module.bsl paths), attributes, tabular sections, commands, templates, and XML paths.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Object name (exact or substring), e.g. "ТестОтладкиОбработки" or "Номенклатура".',
        },
        category: {
          type: 'string',
          description: 'Optional category key (e.g. Catalogs, Documents, DataProcessors, ExternalDataProcessors).',
        },
        sourceSet: {
          type: 'string',
          description: 'Optional source set name.',
        },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_search_code',
    description: 'Search text across BSL and XML files in the open 1C project.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Case-insensitive text to search for.',
        },
        subPath: {
          type: 'string',
          description: 'Optional subfolder relative to project root (or absolute path) to scope the search.',
        },
        maxResults: {
          type: 'number',
          description: 'Maximum matches to return (default 100).',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_search_symbols',
    description: 'Fast search for BSL procedures and functions across the indexed 1C project.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Procedure/function name substring (or empty string to list symbols).',
        },
        limit: {
          type: 'number',
          description: 'Maximum symbols to return (default 100).',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_read_file',
    description: 'Read a BSL, XML, or text file from the project with line numbers and UTF-8 BOM status.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to file (absolute or relative to project root).',
        },
        startLine: {
          type: 'number',
          description: 'Optional 1-based start line.',
        },
        endLine: {
          type: 'number',
          description: 'Optional 1-based end line (inclusive).',
        },
      },
      required: ['filePath'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_write_file',
    description:
      'Write or patch a BSL/XML/text file inside the open project. Preserves UTF-8 BOM for .bsl/.xml, updates symbol cache, refreshes the live open tab in Nexo BSL, and optionally opens the file in the editor.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to file (absolute or relative to project root).',
        },
        content: {
          type: 'string',
          description: 'Full new file content. Mutually exclusive with edits.',
        },
        edits: {
          type: 'array',
          description: 'Targeted text replacements applied sequentially. Mutually exclusive with content.',
          items: {
            type: 'object',
            properties: {
              oldText: { type: 'string', description: 'Exact text to replace.' },
              newText: { type: 'string', description: 'Replacement text.' },
              replaceAll: { type: 'boolean', description: 'Replace all occurrences instead of requiring a unique match.' },
            },
            required: ['oldText', 'newText'],
            additionalProperties: false,
          },
        },
        openInEditor: {
          type: 'boolean',
          description: 'Open/focus this file live in Nexo BSL after saving (default true).',
        },
        lintAfterWrite: {
          type: 'boolean',
          description: 'For .bsl files, run NexoLint immediately and include diagnostics in the response (default true).',
        },
      },
      required: ['filePath'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_lint_file',
    description:
      'Run NexoLint static BSL analyzer on a single .bsl file (or raw BSL code string). Returns syntax errors, warnings, line/column locations, methods outline, and available quick-fixes. Optionally applies preferred quick-fixes.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to a .bsl file (absolute or relative to project root).',
        },
        code: {
          type: 'string',
          description: 'Optional raw BSL source text to lint instead of reading from disk.',
        },
        applyFixes: {
          type: 'boolean',
          description: 'If true (and filePath is given), auto-apply preferred NexoLint quick-fixes to the file and save.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_lint_folder',
    description:
      'Run NexoLint across all .bsl files in the open project or a specific subfolder (e.g. an extension folder).',
    inputSchema: {
      type: 'object',
      properties: {
        folderPath: {
          type: 'string',
          description: 'Optional folder path (absolute or relative to project root). Defaults to the open project root.',
        },
        maxDiagnostics: {
          type: 'number',
          description: 'Maximum diagnostic entries to return (default 200).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_get_form',
    description:
      'Load a 1C Managed Form (Form.xml) via Nexo form parser: returns form title, properties, events, attributes, commands, parameters, child items hierarchy, and module path.',
    inputSchema: {
      type: 'object',
      properties: {
        formXmlPath: {
          type: 'string',
          description: 'Path to Form.xml (absolute or relative to project root).',
        },
        openInEditor: {
          type: 'boolean',
          description: 'Optional: also open this form live in the Nexo BSL form editor.',
        },
      },
      required: ['formXmlPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_edit_form',
    description:
      'Safely edit a 1C Managed Form (Form.xml) using Nexo form serializer (preserving valid 1C XML format, IDs, and UTF-8 BOM) and refresh the live form editor & Taxi preview.',
    inputSchema: {
      type: 'object',
      properties: {
        formXmlPath: {
          type: 'string',
          description: 'Path to Form.xml (absolute or relative to project root).',
        },
        title: {
          type: 'string',
          description: 'Optional new Russian title for the form.',
        },
        addAttributes: {
          type: 'array',
          description: 'Form attributes to add.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              title: { type: 'string' },
              types: {
                type: 'array',
                items: { type: 'string' },
                description: '1C XML types, e.g. ["xs:string"], ["xs:decimal"], ["xs:boolean"], ["xs:dateTime"], ["cfg:CatalogRef.Номенклатура"].',
              },
              savedData: { type: 'boolean' },
            },
            required: ['name'],
            additionalProperties: false,
          },
        },
        addCommands: {
          type: 'array',
          description: 'Form commands to add.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              title: { type: 'string' },
              action: { type: 'string', description: 'BSL handler procedure name in Form Module.' },
              toolTip: { type: 'string' },
              modifiesSavedData: { type: 'boolean' },
            },
            required: ['name'],
            additionalProperties: false,
          },
        },
        addItems: {
          type: 'array',
          description: 'Form UI elements (InputField, Button, UsualGroup, LabelDecoration, CheckBoxField, Table, etc.) to add.',
          items: {
            type: 'object',
            properties: {
              tag: {
                type: 'string',
                description: '1C form element tag: InputField, Button, UsualGroup, LabelDecoration, CheckBoxField, RadioButtonField, Table, Pages, Page, CommandBar.',
              },
              name: { type: 'string' },
              title: { type: 'string' },
              dataPath: { type: 'string', description: 'For fields/tables, e.g. "Объект.Наименование" or attribute name.' },
              commandName: { type: 'string', description: 'For Button, e.g. "Form.Command.Выполнить".' },
              parentName: {
                type: 'string',
                description: 'Optional name of existing group/page/AutoCommandBar to append into. If omitted, adds to root ChildItems.',
              },
              groupDirection: { type: 'string', description: 'For UsualGroup: Vertical, Horizontal, AlwaysHorizontal.' },
              readOnly: { type: 'boolean' },
              visible: { type: 'boolean' },
              enabled: { type: 'boolean' },
              events: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    handler: { type: 'string' },
                  },
                  required: ['name', 'handler'],
                  additionalProperties: false,
                },
              },
            },
            required: ['tag', 'name'],
            additionalProperties: false,
          },
        },
        updateItems: {
          type: 'array',
          description: 'Update properties or events of existing form items by name.',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              title: { type: 'string' },
              dataPath: { type: 'string' },
              commandName: { type: 'string' },
              readOnly: { type: 'boolean' },
              visible: { type: 'boolean' },
              enabled: { type: 'boolean' },
              events: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    handler: { type: 'string' },
                  },
                  required: ['name', 'handler'],
                  additionalProperties: false,
                },
              },
            },
            required: ['name'],
            additionalProperties: false,
          },
        },
        removeItems: {
          type: 'array',
          items: { type: 'string' },
          description: 'Names of form items to remove.',
        },
        removeAttributes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Names of form attributes to remove.',
        },
        removeCommands: {
          type: 'array',
          items: { type: 'string' },
          description: 'Names of form commands to remove.',
        },
        openInEditor: {
          type: 'boolean',
          description: 'Open/focus this form in the live Nexo BSL form editor after saving (default true).',
        },
      },
      required: ['formXmlPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_create_metadata_object',
    description:
      'Create a new 1C metadata object (e.g. Catalog, Document, CommonModule, DataProcessor, Report, InformationRegister, AccumulationRegister, Enum) in a configuration or extension source set and refresh Nexo tree.',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description:
            'Metadata category key: Catalogs, Documents, CommonModules, DataProcessors, Reports, InformationRegisters, AccumulationRegisters, Enums, Constants, ChartsOfCharacteristicTypes, Subsystems, Roles, etc.',
        },
        name: {
          type: 'string',
          description: 'Object name (valid 1C identifier).',
        },
        sourceSet: {
          type: 'string',
          description: 'Target source set name. Defaults to the first EXTENSION or CONFIGURATION source set.',
        },
      },
      required: ['category', 'name'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_add_metadata_child',
    description:
      'Add a child element (Attribute, Dimension, Resource, TabularSection, EnumValue, Form, Module, Command, Template) to an existing 1C metadata object XML and refresh Nexo tree.',
    inputSchema: {
      type: 'object',
      properties: {
        objectXmlPath: {
          type: 'string',
          description: 'Path to the metadata object XML file (absolute or relative to project root).',
        },
        kind: {
          type: 'string',
          enum: [
            'Attribute',
            'Dimension',
            'Resource',
            'TabularSection',
            'EnumValue',
            'Form',
            'Module',
            'Command',
            'Template',
            'AddressingAttribute',
          ],
        },
        name: { type: 'string', description: 'Optional name for the new child element.' },
        synonym: { type: 'string', description: 'Optional Russian synonym.' },
        tabularSectionName: {
          type: 'string',
          description: 'When adding an Attribute inside a TabularSection, specify the TabularSection name.',
        },
        moduleKind: {
          type: 'string',
          description: 'For kind="Module": ObjectModule, ManagerModule, RecordSetModule, CommandModule, etc.',
        },
        formPurpose: {
          type: 'string',
          enum: ['object', 'list', 'choice', 'folder', 'folderChoice', 'record', 'arbitrary'],
          description: 'For kind="Form": form purpose preset.',
        },
        setAsDefault: {
          type: 'boolean',
          description: 'For kind="Form": set as default form on the object.',
        },
      },
      required: ['objectXmlPath', 'kind'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_create_extension',
    description: 'Create a new 1C CFE extension (Configuration.xml) inside the project and reload the workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Extension identifier name.' },
        namePrefix: { type: 'string', description: 'Prefix for extension objects, e.g. "Расш_".' },
        folderName: { type: 'string', description: 'Folder name (defaults to name).' },
        synonym: { type: 'string', description: 'Russian synonym.' },
        purpose: {
          type: 'string',
          enum: ['Customization', 'AddOn', 'Patch'],
          description: 'Extension purpose (default Customization).',
        },
        parentDir: {
          type: 'string',
          description: 'Optional parent directory (defaults to src/cfe or project root).',
        },
      },
      required: ['name', 'namePrefix'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_borrow_to_extension',
    description:
      'Borrow an existing metadata object (or its form/attribute/command/template) from the main configuration into an extension.',
    inputSchema: {
      type: 'object',
      properties: {
        objectName: { type: 'string', description: 'Name of the source object in main configuration.' },
        category: { type: 'string', description: 'Optional metadata category key.' },
        targetExtension: { type: 'string', description: 'Name of the target extension source set.' },
        formName: { type: 'string', description: 'Optional form name to borrow.' },
      },
      required: ['objectName', 'targetExtension'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_git_status',
    description: 'Get Git repository status for the open project: current branch, branches, changed files, and recent commits.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_1c_action',
    description:
      'Run 1C:Enterprise platform actions using the infobase settings already configured in Nexo BSL (credentials are never exposed): check config syntax, load extension XML into DB, partial load changed files, export .cfe, or launch 1C Enterprise.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'check-config',
            'check-extension',
            'load-extension-xml',
            'load-partial',
            'dump-extension-cfe',
            'launch-enterprise',
          ],
          description: '1C operation to execute.',
        },
        extensionName: {
          type: 'string',
          description: 'Extension name (for extension actions).',
        },
        dirPath: {
          type: 'string',
          description: 'Optional XML folder path (defaults to configured extension source path).',
        },
        filePath: {
          type: 'string',
          description: 'Optional .cfe output path (for dump-extension-cfe).',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'nexo_debug_status',
    description:
      'Inspect the live 1C HTTP debugger session inside Nexo BSL: status, attached targets, call stack, stopped file/line, and optionally evaluate local variables when paused.',
    inputSchema: {
      type: 'object',
      properties: {
        includeLocals: {
          type: 'boolean',
          description: 'When paused at a breakpoint, also evaluate local variables (default true).',
        },
      },
      additionalProperties: false,
    },
  },
];

export class NexoMcpServer {
  private hooks: McpRuntimeHooks;
  private settings: McpSettings;
  private server: http.Server | null = null;
  private running = false;
  private lastError: string | undefined;
  private toolCallsCount = 0;
  private lastToolCall?: { name: string; at: number; ok: boolean };
  private streamSessions = new Set<string>();
  private sseSessions = new Map<string, SseSession>();

  constructor(hooks: McpRuntimeHooks, initialSettings?: Partial<McpSettings>) {
    this.hooks = hooks;
    this.settings = normalizeMcpSettings(initialSettings);
  }

  public getSettingsFilePath(): string | null {
    const dir = this.hooks.getUserDataDir?.();
    if (!dir) return null;
    return path.join(dir, 'mcp-settings.json');
  }

  public loadSavedSettings(): McpSettings {
    const filePath = this.getSettingsFilePath();
    if (filePath && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<McpSettings>;
        this.settings = normalizeMcpSettings(parsed);
        return { ...this.settings };
      } catch {
        // ignore corrupted settings file
      }
    }
    this.settings = normalizeMcpSettings(this.settings);
    return { ...this.settings };
  }

  private persistSettings(): void {
    const filePath = this.getSettingsFilePath();
    if (!filePath) return;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(this.settings, null, 2), 'utf8');
    } catch {
      // ignore persistence error
    }
  }

  public getSettings(): McpSettings {
    return { ...this.settings };
  }

  public getStatus(): McpServerStatus {
    const port = this.settings.port;
    return {
      running: this.running,
      enabled: this.settings.enabled,
      port,
      url: `http://127.0.0.1:${port}/mcp`,
      sseUrl: `http://127.0.0.1:${port}/sse`,
      activeSessions: this.streamSessions.size + this.sseSessions.size,
      toolCallsCount: this.toolCallsCount,
      lastToolCall: this.lastToolCall ? { ...this.lastToolCall } : undefined,
      error: this.lastError,
    };
  }

  private emitStatus(): void {
    this.hooks.onStatusChange?.(this.getStatus());
  }

  public async applySettings(
    raw?: Partial<McpSettings> | null,
    persist = true
  ): Promise<McpServerStatus> {
    const prev = { ...this.settings };
    this.settings = normalizeMcpSettings({ ...this.settings, ...(raw ?? {}) });
    if (persist) {
      this.persistSettings();
    }

    if (!this.settings.enabled) {
      await this.stop();
      this.lastError = undefined;
      this.emitStatus();
      return this.getStatus();
    }

    const needsRestart = !this.running || prev.port !== this.settings.port;
    if (needsRestart) {
      await this.stop();
      await this.start();
    } else {
      this.emitStatus();
    }
    return this.getStatus();
  }

  public async start(): Promise<McpServerStatus> {
    if (!this.settings.enabled) {
      this.running = false;
      this.lastError = undefined;
      this.emitStatus();
      return this.getStatus();
    }
    if (this.server && this.running) {
      return this.getStatus();
    }

    this.lastError = undefined;
    const srv = http.createServer((req, res) => {
      void this.handleHttpRequest(req, res).catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.hooks.onLog?.('ERROR', `MCP HTTP error: ${msg}`);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: msg } }));
        }
      });
    });

    await new Promise<void>((resolve) => {
      srv.once('error', (err: NodeJS.ErrnoException) => {
        this.running = false;
        this.server = null;
        this.lastError =
          err.code === 'EADDRINUSE'
            ? `Порт ${this.settings.port} уже занят другим процессом`
            : err.message || String(err);
        this.hooks.onLog?.('WARN', `MCP server failed to start on 127.0.0.1:${this.settings.port}: ${this.lastError}`);
        resolve();
      });
      srv.listen(this.settings.port, '127.0.0.1', () => {
        this.server = srv;
        this.running = true;
        this.lastError = undefined;
        this.hooks.onLog?.('INFO', `MCP server listening on http://127.0.0.1:${this.settings.port}/mcp`);
        resolve();
      });
    });

    this.emitStatus();
    return this.getStatus();
  }

  public async stop(): Promise<void> {
    for (const sess of this.sseSessions.values()) {
      try {
        sess.res.end();
      } catch {
        // ignore
      }
    }
    this.sseSessions.clear();
    this.streamSessions.clear();

    const srv = this.server;
    this.server = null;
    this.running = false;
    if (srv) {
      await new Promise<void>((resolve) => {
        srv.close(() => resolve());
      });
      this.hooks.onLog?.('INFO', 'MCP server stopped');
    }
    this.emitStatus();
  }

  private setCorsHeaders(res: http.ServerResponse): void {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Authorization');
    res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, MCP-Protocol-Version');
  }

  private readJsonBody(req: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let total = 0;
      req.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_BODY_BYTES) {
          reject(new Error('Request body exceeds 16 MB limit'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  private async handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    this.setCorsHeaders(res);
    const method = (req.method || 'GET').toUpperCase();
    const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${this.settings.port}`);
    const pathname = parsedUrl.pathname;

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Health endpoint
    if (method === 'GET' && pathname === '/health') {
      const snap = this.hooks.getUiSnapshot();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          name: 'nexo-bsl',
          version: this.hooks.getAppVersion(),
          mcpUrl: `http://127.0.0.1:${this.settings.port}/mcp`,
          sseUrl: `http://127.0.0.1:${this.settings.port}/sse`,
          projectRoot: snap.projectRoot,
          toolsCount: MCP_TOOLS.length,
        })
      );
      return;
    }

    // Legacy MCP SSE transport: GET /sse + POST /messages?sessionId=...
    if (method === 'GET' && pathname === '/sse') {
      const sessionId = crypto.randomUUID();
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      res.write(`event: endpoint\ndata: /messages?sessionId=${sessionId}\n\n`);
      const sess: SseSession = { id: sessionId, res, createdAt: Date.now() };
      this.sseSessions.set(sessionId, sess);
      this.emitStatus();
      const keepAlive = setInterval(() => {
        if (!res.writableEnded) {
          res.write(': ping\n\n');
        }
      }, 20000);
      req.on('close', () => {
        clearInterval(keepAlive);
        this.sseSessions.delete(sessionId);
        this.emitStatus();
      });
      return;
    }

    if (method === 'POST' && pathname === '/messages') {
      const sessionId = parsedUrl.searchParams.get('sessionId') || '';
      const raw = await this.readJsonBody(req);
      let msg: JsonRpcRequest;
      try {
        msg = JSON.parse(raw) as JsonRpcRequest;
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }));
        return;
      }
      const response = await this.handleJsonRpc(msg);
      const sess = this.sseSessions.get(sessionId);
      if (sess && !sess.res.writableEnded) {
        if (response !== null) {
          sess.res.write(`event: message\ndata: ${JSON.stringify(response)}\n\n`);
        }
        res.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
      } else if (response !== null) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(response));
      } else {
        res.writeHead(202);
        res.end();
      }
      return;
    }

    // Modern Streamable HTTP MCP transport: /mcp (and root / for convenience)
    if (pathname === '/mcp' || pathname === '/') {
      if (method === 'GET') {
        // Optional SSE stream for server-initiated notifications
        const sessionId = String(req.headers['mcp-session-id'] || crypto.randomUUID());
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'Mcp-Session-Id': sessionId,
        });
        res.write(': connected\n\n');
        const sess: SseSession = { id: sessionId, res, createdAt: Date.now() };
        this.sseSessions.set(sessionId, sess);
        this.emitStatus();
        const keepAlive = setInterval(() => {
          if (!res.writableEnded) res.write(': ping\n\n');
        }, 20000);
        req.on('close', () => {
          clearInterval(keepAlive);
          this.sseSessions.delete(sessionId);
          this.emitStatus();
        });
        return;
      }

      if (method === 'DELETE') {
        const sessionId = String(req.headers['mcp-session-id'] || '');
        if (sessionId) {
          this.streamSessions.delete(sessionId);
          const sse = this.sseSessions.get(sessionId);
          if (sse) {
            try {
              sse.res.end();
            } catch {
              // ignore
            }
            this.sseSessions.delete(sessionId);
          }
          this.emitStatus();
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (method === 'POST') {
        const raw = await this.readJsonBody(req);
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON' } }));
          return;
        }

        let sessionId = String(req.headers['mcp-session-id'] || '').trim();
        const messages: JsonRpcRequest[] = Array.isArray(parsed) ? parsed : [parsed as JsonRpcRequest];

        // Assign session ID on initialize
        if (!sessionId && messages.some((m) => m?.method === 'initialize')) {
          sessionId = crypto.randomUUID();
          this.streamSessions.add(sessionId);
          this.emitStatus();
        }

        const responses: Record<string, unknown>[] = [];
        for (const msg of messages) {
          const resp = await this.handleJsonRpc(msg);
          if (resp !== null) responses.push(resp);
        }

        if (responses.length === 0) {
          const headers: Record<string, string> = {};
          if (sessionId) headers['Mcp-Session-Id'] = sessionId;
          res.writeHead(202, headers);
          res.end();
          return;
        }

        const headers: Record<string, string> = {
          'Content-Type': 'application/json; charset=utf-8',
        };
        if (sessionId) headers['Mcp-Session-Id'] = sessionId;
        res.writeHead(200, headers);
        res.end(JSON.stringify(Array.isArray(parsed) ? responses : responses[0]));
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not Found', endpoints: ['/mcp', '/sse', '/health'] }));
  }

  public async handleJsonRpc(msg: JsonRpcRequest): Promise<Record<string, unknown> | null> {
    if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string') {
      return {
        jsonrpc: '2.0',
        id: msg?.id ?? null,
        error: { code: -32600, message: 'Invalid Request' },
      };
    }

    const isNotification = msg.id === undefined;
    const id = msg.id ?? null;

    if (msg.method === 'notifications/initialized' || msg.method === 'notifications/cancelled') {
      return null;
    }

    if (msg.method === 'ping') {
      return isNotification ? null : { jsonrpc: '2.0', id, result: {} };
    }

    if (msg.method === 'initialize') {
      const requested = String(msg.params?.protocolVersion ?? '');
      const protocolVersion = (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
        ? requested
        : SUPPORTED_PROTOCOL_VERSIONS[0];
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: {
            name: 'nexo-bsl',
            version: this.hooks.getAppVersion(),
          },
          instructions:
            'Nexo BSL live 1C:Enterprise IDE MCP server. Use nexo_get_workspace to inspect the open project and tabs. You can both work directly with BSL code, Managed Forms, NexoLint, metadata, Git, and 1C actions AND drive the live Nexo BSL interface directly via nexo_ui_snapshot, nexo_ui_click, nexo_ui_type, nexo_ui_panel, and nexo_screenshot.',
        },
      };
    }

    if (msg.method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: MCP_TOOLS,
        },
      };
    }

    if (msg.method === 'resources/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          resources: [
            {
              uri: 'nexo://workspace',
              name: 'Nexo BSL Workspace State',
              description: 'Live open 1C project, source sets, open tabs, and active tab in Nexo BSL.',
              mimeType: 'application/json',
            },
            {
              uri: 'nexo://active-file',
              name: 'Active Editor File',
              description: 'Content of the currently active BSL/XML/Form tab in Nexo BSL.',
              mimeType: 'text/plain',
            },
          ],
        },
      };
    }

    if (msg.method === 'resources/read') {
      const uri = String(msg.params?.uri ?? '');
      if (uri === 'nexo://workspace') {
        const payload = this.buildWorkspaceSummary();
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(payload, null, 2),
              },
            ],
          },
        };
      }
      if (uri === 'nexo://active-file') {
        const snap = this.hooks.getUiSnapshot();
        const active = snap.openTabs.find((t) => t.id === snap.activeTabId);
        if (!active || !active.filePath || !fs.existsSync(active.filePath)) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32002, message: 'No active file tab is currently open in Nexo BSL' },
          };
        }
        const read = await readTextFile(active.filePath);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'text/plain',
                text: read.content,
              },
            ],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32002, message: `Unknown resource URI: ${uri}` },
      };
    }

    if (msg.method === 'tools/call') {
      const toolName = String(msg.params?.name ?? '');
      const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      const t0 = Date.now();
      let result: McpToolCallResult;
      try {
        result = await this.executeTool(toolName, args);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        result = textResult(`Tool "${toolName}" failed: ${message}`, true);
      }
      const ok = !result.isError;
      this.toolCallsCount++;
      this.lastToolCall = { name: toolName, at: Date.now(), ok };
      this.hooks.onLog?.(
        ok ? 'INFO' : 'WARN',
        `MCP tool ${toolName} (${Date.now() - t0}ms) -> ${ok ? 'OK' : 'ERROR'}`
      );
      this.emitStatus();
      return isNotification ? null : { jsonrpc: '2.0', id, result };
    }

    return isNotification
      ? null
      : {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${msg.method}` },
        };
  }

  private buildWorkspaceSummary(): Record<string, unknown> {
    const snap = this.hooks.getUiSnapshot();
    const s = snap.oneCSettings;
    return {
      appVersion: this.hooks.getAppVersion(),
      projectRoot: snap.projectRoot,
      projectName: snap.projectName ?? null,
      gitBranch: snap.gitBranch ?? null,
      sourceSets: snap.sourceSets.map((ss) => ({
        name: ss.name,
        type: ss.type,
        absPath: ss.absPath,
        configName: ss.configName,
        configSynonym: ss.configSynonym,
        version: ss.version,
      })),
      openTabs: snap.openTabs,
      activeTabId: snap.activeTabId,
      cursor: snap.cursor ?? null,
      dirtyExtensions: snap.dirtyExtensions,
      oneCConfigured: Boolean(s?.platformExePath),
      oneCConnectionType: s?.connectionType ?? null,
      mcpPermissions: {
        allowWrites: this.settings.allowWrites,
        allowOneCActions: this.settings.allowOneCActions,
      },
    };
  }

  private getAllowedRoots(): string[] {
    const snap = this.hooks.getUiSnapshot();
    const roots: string[] = [];
    if (snap.projectRoot) roots.push(path.resolve(snap.projectRoot));
    for (const ss of snap.sourceSets) {
      if (ss.absPath) roots.push(path.resolve(ss.absPath));
    }
    return [...new Set(roots)];
  }

  private resolveProjectPath(inputPath: string, requireInsideProject = false): string {
    const raw = String(inputPath ?? '').trim();
    if (!raw) throw new Error('Путь к файлу не указан');
    const snap = this.hooks.getUiSnapshot();
    const resolved = path.isAbsolute(raw)
      ? path.resolve(raw)
      : snap.projectRoot
        ? path.resolve(snap.projectRoot, raw)
        : path.resolve(raw);

    if (requireInsideProject) {
      const roots = this.getAllowedRoots();
      if (roots.length > 0 && !roots.some((r) => isPathInsideDir(resolved, r))) {
        throw new Error(
          `Путь "${resolved}" находится вне открытого проекта Nexo BSL (${roots[0]}). Откройте нужный проект через nexo_open_project.`
        );
      }
    }
    return resolved;
  }

  private ensureWritesAllowed(): void {
    if (!this.settings.allowWrites) {
      throw new Error(
        'Запись через MCP отключена в настройках Nexo BSL (включите «Разрешить агенту редактировать файлы, формы и метаданные»).'
      );
    }
  }

  private ensureOneCAllowed(): void {
    if (!this.settings.allowOneCActions) {
      throw new Error(
        'Операции с 1С через MCP отключены в настройках Nexo BSL (включите «Разрешить агенту операции с 1С»).'
      );
    }
  }

  private async getEffectiveSourceSets(): Promise<{ rootPath: string; sourceSets: SourceSetInfo[] }> {
    const snap = this.hooks.getUiSnapshot();
    if (!snap.projectRoot) {
      throw new Error('В Nexo BSL сейчас не открыт проект. Вызовите nexo_open_project или откройте папку в редакторе.');
    }
    if (snap.sourceSets.length > 0) {
      return { rootPath: snap.projectRoot, sourceSets: snap.sourceSets };
    }
    const info = await openProject(snap.projectRoot);
    return { rootPath: info.rootPath, sourceSets: info.sourceSets };
  }

  private async findMetadataObject(
    name: string,
    category?: string,
    sourceSetName?: string
  ): Promise<{ obj: IndexedObject; sourceSet: SourceSetInfo }> {
    const { sourceSets } = await this.getEffectiveSourceSets();
    const filteredSets = sourceSetName
      ? sourceSets.filter(
          (s) =>
            s.name.toLowerCase() === sourceSetName.toLowerCase() ||
            (s.configName && s.configName.toLowerCase() === sourceSetName.toLowerCase())
        )
      : sourceSets;

    const targetName = name.toLowerCase();
    const targetCat = category?.toLowerCase();
    let partialMatch: { obj: IndexedObject; sourceSet: SourceSetInfo } | null = null;

    for (const ss of filteredSets) {
      const cats = await indexSourceSet(ss);
      for (const cat of cats) {
        if (
          targetCat &&
          cat.key.toLowerCase() !== targetCat &&
          !cat.label.toLowerCase().includes(targetCat)
        ) {
          continue;
        }
        for (const obj of cat.objects) {
          if (obj.name.toLowerCase() === targetName) {
            return { obj, sourceSet: ss };
          }
          if (
            !partialMatch &&
            (obj.name.toLowerCase().includes(targetName) ||
              (obj.synonym && obj.synonym.toLowerCase().includes(targetName)))
          ) {
            partialMatch = { obj, sourceSet: ss };
          }
        }
      }
    }

    if (partialMatch) return partialMatch;
    throw new Error(`Объект метаданных "${name}" не найден в проекте.`);
  }

  private async executeTool(name: string, args: Record<string, unknown>): Promise<McpToolCallResult> {
    switch (name) {
      case 'nexo_get_workspace': {
        return textResult(this.buildWorkspaceSummary());
      }

      case 'nexo_open_project': {
        const rootPath = path.resolve(String(args.rootPath ?? '').trim());
        if (!rootPath || !fs.existsSync(rootPath) || !fs.statSync(rootPath).isDirectory()) {
          return textResult(`Папка проекта не найдена: ${rootPath}`, true);
        }
        const uiRes = await this.hooks.runUiCommand('openProject', { rootPath }, 30000);
        if (!uiRes.ok) {
          return textResult(uiRes.error || 'Не удалось открыть проект в окне Nexo BSL', true);
        }
        return textResult({
          ok: true,
          openedProject: rootPath,
          workspace: this.buildWorkspaceSummary(),
        });
      }

      case 'nexo_open_file': {
        const filePath = this.resolveProjectPath(String(args.filePath ?? ''), false);
        if (!fs.existsSync(filePath)) {
          return textResult(`Файл не найден: ${filePath}`, true);
        }
        const isForm = path.basename(filePath).toLowerCase() === 'form.xml';
        const line = typeof args.line === 'number' && args.line > 0 ? Math.floor(args.line) : undefined;
        const formSubView =
          args.formSubView === 'design' || args.formSubView === 'module' || args.formSubView === 'xml'
            ? args.formSubView
            : undefined;

        const cmdType: McpUiCommand['type'] = isForm ? 'openForm' : 'openFile';
        const uiRes = await this.hooks.runUiCommand(cmdType, {
          filePath,
          line,
          formSubView,
        });
        if (!uiRes.ok) {
          return textResult(uiRes.error || `Не удалось открыть файл ${filePath} в Nexo BSL`, true);
        }
        return textResult({
          ok: true,
          filePath,
          kind: isForm ? 'form' : filePath.toLowerCase().endsWith('.bsl') ? 'bsl' : 'text',
          line: line ?? null,
          formSubView: formSubView ?? null,
        });
      }

      case 'nexo_screenshot': {
        if (!this.hooks.captureWindowPng) {
          return textResult('Снятие скриншота недоступно в текущем окружении (нет GUI окна).', true);
        }
        const shot = await this.hooks.captureWindowPng();
        if (!shot) {
          return textResult('Окно Nexo BSL недоступно или свёрнуто — не удалось снять скриншот.', true);
        }
        return {
          content: [
            {
              type: 'text',
              text: `Скриншот окна Nexo BSL (${shot.width}x${shot.height} PNG).`,
            },
            {
              type: 'image',
              data: shot.base64,
              mimeType: 'image/png',
            },
          ],
        };
      }

      case 'nexo_ui_snapshot': {
        if (!this.hooks.uiSnapshot) {
          return textResult('Инспекция UI недоступна в текущем окружении (нет GUI окна).', true);
        }
        const data = await this.hooks.uiSnapshot({
          filter: typeof args.filter === 'string' ? args.filter : undefined,
          limit: typeof args.limit === 'number' ? Math.max(1, Math.min(400, Math.floor(args.limit))) : 120,
        });
        return textResult(data);
      }

      case 'nexo_ui_click': {
        if (!this.hooks.uiClick) {
          return textResult('Клик по UI недоступен в текущем окружении (нет GUI окна).', true);
        }
        const res = await this.hooks.uiClick({
          text: typeof args.text === 'string' ? args.text : undefined,
          selector: typeof args.selector === 'string' ? args.selector : undefined,
          x: typeof args.x === 'number' ? args.x : undefined,
          y: typeof args.y === 'number' ? args.y : undefined,
          index: typeof args.index === 'number' ? Math.max(0, Math.floor(args.index)) : 0,
          doubleClick: Boolean(args.doubleClick),
          rightClick: Boolean(args.rightClick),
        });
        return textResult(res, !res.ok);
      }

      case 'nexo_ui_type': {
        if (!this.hooks.uiType) {
          return textResult('Ввод в UI недоступен в текущем окружении (нет GUI окна).', true);
        }
        const res = await this.hooks.uiType({
          text: typeof args.text === 'string' ? args.text : undefined,
          selector: typeof args.selector === 'string' ? args.selector : undefined,
          label: typeof args.label === 'string' ? args.label : undefined,
          placeholder: typeof args.placeholder === 'string' ? args.placeholder : undefined,
          clear: args.clear !== false,
          key: typeof args.key === 'string' ? args.key : undefined,
        });
        return textResult(res, !res.ok);
      }

      case 'nexo_ui_panel': {
        const action = String(args.action ?? '').trim();
        if (!action) return textResult('Параметр action обязателен', true);
        const uiRes = await this.hooks.runUiCommand('uiPanel', {
          action,
          sidebar: args.sidebar,
          rightTab: args.rightTab,
          consoleTab: args.consoleTab,
          theme: args.theme,
        });
        if (!uiRes.ok) {
          return textResult(uiRes.error || `Не удалось выполнить UI-действие ${action}`, true);
        }
        return textResult({ ok: true, action, ...(typeof uiRes.data === 'object' && uiRes.data ? uiRes.data : {}) });
      }

      case 'nexo_list_metadata': {
        const { sourceSets } = await this.getEffectiveSourceSets();
        const sourceFilter = typeof args.sourceSet === 'string' ? args.sourceSet.trim().toLowerCase() : '';
        const catFilter = typeof args.category === 'string' ? args.category.trim().toLowerCase() : '';
        const nameFilter = typeof args.filter === 'string' ? args.filter.trim().toLowerCase() : '';
        const limit = typeof args.limit === 'number' && args.limit > 0 ? Math.min(1000, Math.floor(args.limit)) : 200;

        const items: Record<string, unknown>[] = [];
        let totalMatched = 0;

        for (const ss of sourceSets) {
          if (
            sourceFilter &&
            ss.name.toLowerCase() !== sourceFilter &&
            !(ss.configName && ss.configName.toLowerCase() === sourceFilter)
          ) {
            continue;
          }
          const cats = await indexSourceSet(ss);
          for (const cat of cats) {
            if (
              catFilter &&
              cat.key.toLowerCase() !== catFilter &&
              !cat.label.toLowerCase().includes(catFilter)
            ) {
              continue;
            }
            for (const obj of cat.objects) {
              if (
                nameFilter &&
                !obj.name.toLowerCase().includes(nameFilter) &&
                !(obj.synonym && obj.synonym.toLowerCase().includes(nameFilter))
              ) {
                continue;
              }
              totalMatched++;
              if (items.length < limit) {
                items.push({
                  sourceSet: ss.name,
                  category: cat.key,
                  categoryLabel: cat.label,
                  name: obj.name,
                  synonym: obj.synonym || obj.name,
                  xmlPath: obj.xmlPath,
                });
              }
            }
          }
        }

        return textResult({
          totalMatched,
          returned: items.length,
          objects: items,
        });
      }

      case 'nexo_get_object_details': {
        const objName = String(args.name ?? '').trim();
        if (!objName) return textResult('Параметр name обязателен', true);
        const { obj, sourceSet } = await this.findMetadataObject(
          objName,
          typeof args.category === 'string' ? args.category : undefined,
          typeof args.sourceSet === 'string' ? args.sourceSet : undefined
        );
        const details = await loadObjectDetails(obj);
        return textResult({
          sourceSet: sourceSet.name,
          object: {
            name: obj.name,
            synonym: obj.synonym,
            category: obj.category,
            categoryLabel: obj.categoryLabel,
            xmlPath: obj.xmlPath,
            dirPath: obj.dirPath,
            isLocked: obj.isLocked,
          },
          details,
        });
      }

      case 'nexo_search_code': {
        const query = String(args.query ?? '').trim();
        if (!query) return textResult('Параметр query не может быть пустым', true);
        const snap = this.hooks.getUiSnapshot();
        const folder = args.subPath
          ? this.resolveProjectPath(String(args.subPath), false)
          : snap.projectRoot;
        if (!folder) {
          return textResult('Нет открытого проекта и не указан subPath', true);
        }
        const maxResults =
          typeof args.maxResults === 'number' && args.maxResults > 0 ? Math.min(500, Math.floor(args.maxResults)) : 100;
        const matches = await searchCodeInFolder(folder, query, maxResults);
        return textResult({
          folder,
          query,
          count: matches.length,
          matches,
        });
      }

      case 'nexo_search_symbols': {
        const query = String(args.query ?? '');
        const snap = this.hooks.getUiSnapshot();
        if (!snap.projectRoot) {
          return textResult('В Nexo BSL не открыт проект', true);
        }
        const limit = typeof args.limit === 'number' && args.limit > 0 ? Math.min(500, Math.floor(args.limit)) : 100;
        const result = await searchProjectSymbols(snap.projectRoot, query, limit);
        return textResult({
          query,
          totalIndexed: result.totalIndexed,
          count: result.items.length,
          symbols: result.items,
        });
      }

      case 'nexo_read_file': {
        const filePath = this.resolveProjectPath(String(args.filePath ?? ''), false);
        if (!fs.existsSync(filePath)) {
          return textResult(`Файл не найден: ${filePath}`, true);
        }
        const { content, hasBom } = await readTextFile(filePath);
        const lines = content.split(/\r?\n/);
        const totalLines = lines.length;
        const startLine = typeof args.startLine === 'number' && args.startLine >= 1 ? Math.floor(args.startLine) : 1;
        const endLine =
          typeof args.endLine === 'number' && args.endLine >= startLine
            ? Math.min(totalLines, Math.floor(args.endLine))
            : Math.min(totalLines, startLine + 499);
        const slice = lines.slice(startLine - 1, endLine);
        const numbered = slice.map((l, idx) => `${startLine + idx}: ${l}`).join('\n');
        return textResult({
          filePath,
          hasBom,
          totalLines,
          startLine,
          endLine,
          truncated: endLine < totalLines,
          text: numbered,
        });
      }

      case 'nexo_write_file': {
        this.ensureWritesAllowed();
        const filePath = this.resolveProjectPath(String(args.filePath ?? ''), true);
        const hasContent = typeof args.content === 'string';
        const hasEdits = Array.isArray(args.edits);
        if (hasContent === hasEdits) {
          return textResult('Укажите ровно одно из полей: либо content (полный текст), либо edits (массив замен).', true);
        }

        let nextContent = '';
        let addBom = /\.(bsl|xml)$/i.test(filePath);

        if (hasContent) {
          nextContent = String(args.content);
          if (fs.existsSync(filePath)) {
            const cur = await readTextFile(filePath);
            addBom = cur.hasBom || /\.(bsl|xml)$/i.test(filePath);
          }
        } else {
          if (!fs.existsSync(filePath)) {
            return textResult(`Файл для патча не найден: ${filePath}`, true);
          }
          const cur = await readTextFile(filePath);
          addBom = cur.hasBom || /\.(bsl|xml)$/i.test(filePath);
          nextContent = cur.content;
          const edits = args.edits as { oldText: string; newText: string; replaceAll?: boolean }[];
          for (let i = 0; i < edits.length; i++) {
            const ed = edits[i];
            if (typeof ed?.oldText !== 'string' || typeof ed?.newText !== 'string') {
              return textResult(`Правка #${i + 1}: oldText и newText должны быть строками`, true);
            }
            if (ed.oldText.length === 0) {
              return textResult(`Правка #${i + 1}: oldText не может быть пустым`, true);
            }
            const firstIdx = nextContent.indexOf(ed.oldText);
            if (firstIdx === -1) {
              return textResult(`Правка #${i + 1}: фрагмент oldText не найден в файле ${filePath}`, true);
            }
            if (ed.replaceAll) {
              nextContent = nextContent.split(ed.oldText).join(ed.newText);
            } else {
              const secondIdx = nextContent.indexOf(ed.oldText, firstIdx + ed.oldText.length);
              if (secondIdx !== -1) {
                return textResult(
                  `Правка #${i + 1}: фрагмент oldText встречается несколько раз. Уточните контекст или передайте replaceAll: true.`,
                  true
                );
              }
              nextContent =
                nextContent.slice(0, firstIdx) + ed.newText + nextContent.slice(firstIdx + ed.oldText.length);
            }
          }
        }

        await fsp.mkdir(path.dirname(filePath), { recursive: true });
        await writeTextFile(filePath, nextContent, addBom);
        if (filePath.toLowerCase().endsWith('.bsl')) {
          await updateSymbolCacheForFile(filePath).catch(() => undefined);
        }

        const openInEditor = args.openInEditor !== false;
        if (openInEditor) {
          const isForm = path.basename(filePath).toLowerCase() === 'form.xml';
          await this.hooks
            .runUiCommand(isForm ? 'openForm' : 'openFile', { filePath, forceReload: true })
            .catch(() => undefined);
        } else {
          await this.hooks.runUiCommand('reloadFile', { filePath }).catch(() => undefined);
        }

        const lintAfterWrite = args.lintAfterWrite !== false && filePath.toLowerCase().endsWith('.bsl');
        const diagnostics = lintAfterWrite
          ? checkBslContent(filePath, path.basename(filePath), nextContent, addBom)
          : undefined;

        return textResult({
          ok: true,
          filePath,
          hasBom: addBom,
          bytes: Buffer.byteLength(nextContent, 'utf8'),
          lines: nextContent.split(/\r?\n/).length,
          ...(diagnostics !== undefined
            ? {
                diagnosticsCount: diagnostics.length,
                diagnostics,
              }
            : {}),
        });
      }

      case 'nexo_lint_file': {
        const rawCode = typeof args.code === 'string' ? args.code : undefined;
        const applyFixes = Boolean(args.applyFixes);

        if (rawCode !== undefined) {
          const res = analyzeBsl(rawCode);
          return textResult({
            elapsedMs: res.elapsedMs,
            diagnosticsCount: res.diagnostics.length,
            diagnostics: res.diagnostics,
            methods: res.methods.map((m) => ({
              name: m.name,
              kind: m.kind,
              isExport: m.isExport,
              directive: m.directive,
              line: m.line,
              endLine: m.endLine,
              params: m.paramsRaw,
            })),
          });
        }

        const filePath = this.resolveProjectPath(String(args.filePath ?? ''), false);
        if (!fs.existsSync(filePath)) {
          return textResult(`Файл не найден: ${filePath}`, true);
        }
        const read = await readTextFile(filePath);
        let content = read.content;
        let hasBom = read.hasBom;
        let appliedFixes: string[] = [];

        if (applyFixes) {
          this.ensureWritesAllowed();
          this.resolveProjectPath(filePath, true);
          for (let pass = 0; pass < 10; pass++) {
            const analysis = analyzeBsl(content);
            const fixable = analysis.diagnostics.find((d) => d.fixes && d.fixes.length > 0);
            if (!fixable || !fixable.fixes) break;
            const fix = fixable.fixes.find((f) => f.isPreferred) ?? fixable.fixes[0];
            const updated = applyNexoLintFix(content, fix);
            if (updated === content) break;
            content = updated;
            appliedFixes.push(`${fixable.code} (L${fixable.line}): ${fix.title}`);
          }
          if (appliedFixes.length > 0 || !hasBom) {
            hasBom = true;
            await writeTextFile(filePath, content, true);
            await updateSymbolCacheForFile(filePath).catch(() => undefined);
            await this.hooks.runUiCommand('reloadFile', { filePath }).catch(() => undefined);
          }
        }

        const analysis = analyzeBsl(content);
        const snap = this.hooks.getUiSnapshot();
        const rel = snap.projectRoot ? path.relative(snap.projectRoot, filePath) : path.basename(filePath);
        const diags = checkBslContent(filePath, rel, content, hasBom);

        return textResult({
          filePath,
          hasBom,
          elapsedMs: analysis.elapsedMs,
          ...(applyFixes ? { appliedFixes } : {}),
          diagnosticsCount: diags.length,
          diagnostics: diags,
          methods: analysis.methods.map((m) => ({
            name: m.name,
            kind: m.kind,
            isExport: m.isExport,
            directive: m.directive,
            line: m.line,
            endLine: m.endLine,
            params: m.paramsRaw,
          })),
        });
      }

      case 'nexo_lint_folder': {
        const snap = this.hooks.getUiSnapshot();
        const folderPath = args.folderPath
          ? this.resolveProjectPath(String(args.folderPath), false)
          : snap.projectRoot;
        if (!folderPath || !fs.existsSync(folderPath)) {
          return textResult(`Папка не найдена или не открыт проект: ${folderPath ?? '(none)'}`, true);
        }
        const maxDiagnostics =
          typeof args.maxDiagnostics === 'number' && args.maxDiagnostics > 0
            ? Math.min(1000, Math.floor(args.maxDiagnostics))
            : 200;
        const result = await lintBslFolder(folderPath);
        const errorsCount = result.diagnostics.filter((d) => d.severity === 'error').length;
        const warningsCount = result.diagnostics.filter((d) => d.severity === 'warning').length;
        return textResult({
          folderPath,
          checkedFiles: result.checkedFiles,
          totalDiagnostics: result.diagnostics.length,
          errorsCount,
          warningsCount,
          truncated: result.diagnostics.length > maxDiagnostics,
          diagnostics: result.diagnostics.slice(0, maxDiagnostics),
        });
      }

      case 'nexo_get_form': {
        const formXmlPath = this.resolveProjectPath(String(args.formXmlPath ?? ''), false);
        if (!fs.existsSync(formXmlPath)) {
          return textResult(`Файл Form.xml не найден: ${formXmlPath}`, true);
        }
        const modulePath = path.join(path.dirname(formXmlPath), 'Form', 'Module.bsl');
        const altModulePath = path.join(path.dirname(formXmlPath), 'Module.bsl');
        const resolvedModulePath = fs.existsSync(altModulePath) ? altModulePath : modulePath;
        const snap = this.hooks.getUiSnapshot();
        const baseSourcePath = snap.sourceSets.find((s) => s.type === 'CONFIGURATION')?.absPath;
        const model = await loadFormModel(formXmlPath, resolvedModulePath, baseSourcePath);

        if (args.openInEditor === true) {
          await this.hooks
            .runUiCommand('openForm', { filePath: formXmlPath, formSubView: 'design' })
            .catch(() => undefined);
        }

        return textResult({
          formXmlPath: model.formXmlPath,
          modulePath: model.modulePath,
          hasModule: model.hasModule,
          isExtensionForm: Boolean(model.isExtensionForm),
          formProps: model.formProps ?? {},
          events: model.events,
          attributes: model.attributes.map((a) => ({
            name: a.name,
            id: a.id,
            title: a.title,
            types: a.types,
            typeDisplay: a.typeDisplay,
            mainAttribute: a.mainAttribute,
            savedData: a.savedData,
            fromBase: Boolean(a.fromBase),
          })),
          commands: model.commands.map((c) => ({
            name: c.name,
            id: c.id,
            title: c.title,
            action: c.action,
            toolTip: c.toolTip,
            modifiesSavedData: c.modifiesSavedData,
            fromBase: Boolean(c.fromBase),
          })),
          parameters: model.parameters.map((p: FormParameterNode) => ({
            name: p.name,
            types: p.types,
            typeDisplay: p.typeDisplay,
            keyParameter: p.keyParameter,
          })),
          autoCommandBar: model.autoCommandBar ? summarizeFormItem(model.autoCommandBar) : null,
          childItems: model.childItems.map(summarizeFormItem),
        });
      }

      case 'nexo_edit_form': {
        this.ensureWritesAllowed();
        const formXmlPath = this.resolveProjectPath(String(args.formXmlPath ?? ''), true);
        if (!fs.existsSync(formXmlPath)) {
          return textResult(`Файл Form.xml не найден: ${formXmlPath}`, true);
        }
        const altModulePath = path.join(path.dirname(formXmlPath), 'Module.bsl');
        const snap = this.hooks.getUiSnapshot();
        const baseSourcePath = snap.sourceSets.find((s) => s.type === 'CONFIGURATION')?.absPath;
        const model = await loadFormModel(formXmlPath, altModulePath, baseSourcePath);
        const changes: string[] = [];

        if (typeof args.title === 'string') {
          model.formProps = { ...(model.formProps ?? {}), Title: args.title };
          changes.push(`Title="${args.title}"`);
        }

        if (Array.isArray(args.removeAttributes)) {
          for (const rem of args.removeAttributes as string[]) {
            const before = model.attributes.length;
            model.attributes = model.attributes.filter((a) => a.name.toLowerCase() !== String(rem).toLowerCase());
            if (model.attributes.length !== before) changes.push(`Removed attribute ${rem}`);
          }
        }

        if (Array.isArray(args.removeCommands)) {
          for (const rem of args.removeCommands as string[]) {
            const before = model.commands.length;
            model.commands = model.commands.filter((c) => c.name.toLowerCase() !== String(rem).toLowerCase());
            if (model.commands.length !== before) changes.push(`Removed command ${rem}`);
          }
        }

        if (Array.isArray(args.removeItems)) {
          for (const rem of args.removeItems as string[]) {
            const removed =
              removeFormItemByName(model.childItems, String(rem)) ||
              (model.autoCommandBar ? removeFormItemByName(model.autoCommandBar.children, String(rem)) : false);
            if (removed) changes.push(`Removed item ${rem}`);
          }
        }

        if (Array.isArray(args.addAttributes)) {
          for (const rawAttr of args.addAttributes as Record<string, unknown>[]) {
            const attrName = String(rawAttr.name ?? '').trim();
            if (!attrName) continue;
            if (model.attributes.some((a) => a.name.toLowerCase() === attrName.toLowerCase())) {
              return textResult(`Реквизит формы "${attrName}" уже существует.`, true);
            }
            const id = getNextFormId(model);
            const types =
              Array.isArray(rawAttr.types) && rawAttr.types.length > 0
                ? (rawAttr.types as string[]).map(String)
                : ['xs:string'];
            const node: FormAttributeNode = {
              uid: `attr_${id}_${attrName}`,
              name: attrName,
              id,
              title: typeof rawAttr.title === 'string' ? rawAttr.title : attrName,
              types,
              typeDisplay: types.join(', '),
              mainAttribute: false,
              useAlways: false,
              savedData: Boolean(rawAttr.savedData),
              columns: [],
            };
            model.attributes.push(node);
            changes.push(`Added attribute ${attrName}`);
          }
        }

        if (Array.isArray(args.addCommands)) {
          for (const rawCmd of args.addCommands as Record<string, unknown>[]) {
            const cmdName = String(rawCmd.name ?? '').trim();
            if (!cmdName) continue;
            if (model.commands.some((c) => c.name.toLowerCase() === cmdName.toLowerCase())) {
              return textResult(`Команда формы "${cmdName}" уже существует.`, true);
            }
            const id = getNextFormId(model);
            const node: FormCommandNode = {
              uid: `cmd_${id}_${cmdName}`,
              name: cmdName,
              id,
              title: typeof rawCmd.title === 'string' ? rawCmd.title : cmdName,
              toolTip: typeof rawCmd.toolTip === 'string' ? rawCmd.toolTip : '',
              action: typeof rawCmd.action === 'string' ? rawCmd.action : cmdName,
              modifiesSavedData: Boolean(rawCmd.modifiesSavedData),
            };
            model.commands.push(node);
            changes.push(`Added command ${cmdName}`);
          }
        }

        if (Array.isArray(args.addItems)) {
          for (const rawItem of args.addItems as Record<string, unknown>[]) {
            const itemName = String(rawItem.name ?? '').trim();
            const itemTag = String(rawItem.tag ?? '').trim();
            if (!itemName || !itemTag) continue;
            if (
              findFormItemByName(model.childItems, itemName) ||
              (model.autoCommandBar && findFormItemByName(model.autoCommandBar.children, itemName))
            ) {
              return textResult(`Элемент формы "${itemName}" уже существует.`, true);
            }
            const id = getNextFormId(model);
            const events = Array.isArray(rawItem.events)
              ? (rawItem.events as { name: string; handler: string }[]).map((e) => ({
                  name: String(e.name),
                  handler: String(e.handler),
                }))
              : [];
            const newItem: FormItemNode = {
              uid: `item_${id}_${itemName}`,
              tag: itemTag,
              name: itemName,
              id,
              title: typeof rawItem.title === 'string' ? rawItem.title : '',
              dataPath: typeof rawItem.dataPath === 'string' ? rawItem.dataPath : '',
              commandName: typeof rawItem.commandName === 'string' ? rawItem.commandName : '',
              representation: '',
              groupDirection: typeof rawItem.groupDirection === 'string' ? rawItem.groupDirection : '',
              ...(typeof rawItem.readOnly === 'boolean' ? { readOnly: rawItem.readOnly } : {}),
              ...(typeof rawItem.visible === 'boolean' ? { visible: rawItem.visible } : {}),
              ...(typeof rawItem.enabled === 'boolean' ? { enabled: rawItem.enabled } : {}),
              events,
              children: [],
            };
            const parentName = typeof rawItem.parentName === 'string' ? rawItem.parentName.trim() : '';
            if (parentName) {
              if (
                model.autoCommandBar &&
                (parentName.toLowerCase() === 'autocommandbar' ||
                  parentName.toLowerCase() === model.autoCommandBar.name.toLowerCase())
              ) {
                model.autoCommandBar.children.push(newItem);
              } else {
                const parent = findFormItemByName(model.childItems, parentName);
                if (!parent) {
                  return textResult(`Родительский элемент формы "${parentName}" не найден.`, true);
                }
                parent.children.push(newItem);
              }
            } else {
              model.childItems.push(newItem);
            }
            changes.push(`Added ${itemTag} ${itemName}`);
          }
        }

        if (Array.isArray(args.updateItems)) {
          for (const upd of args.updateItems as Record<string, unknown>[]) {
            const itemName = String(upd.name ?? '').trim();
            if (!itemName) continue;
            const target =
              findFormItemByName(model.childItems, itemName) ||
              (model.autoCommandBar ? findFormItemByName(model.autoCommandBar.children, itemName) : null);
            if (!target) {
              return textResult(`Элемент формы "${itemName}" не найден для обновления.`, true);
            }
            if (typeof upd.title === 'string') target.title = upd.title;
            if (typeof upd.dataPath === 'string') target.dataPath = upd.dataPath;
            if (typeof upd.commandName === 'string') target.commandName = upd.commandName;
            if (typeof upd.readOnly === 'boolean') target.readOnly = upd.readOnly;
            if (typeof upd.visible === 'boolean') target.visible = upd.visible;
            if (typeof upd.enabled === 'boolean') target.enabled = upd.enabled;
            if (Array.isArray(upd.events)) {
              for (const ev of upd.events as { name: string; handler: string }[]) {
                const idx = target.events.findIndex((e) => e.name.toLowerCase() === String(ev.name).toLowerCase());
                if (idx >= 0) target.events[idx].handler = String(ev.handler);
                else target.events.push({ name: String(ev.name), handler: String(ev.handler) });
              }
            }
            changes.push(`Updated item ${itemName}`);
          }
        }

        await saveFormModel(model);
        const openInEditor = args.openInEditor !== false;
        if (openInEditor) {
          await this.hooks
            .runUiCommand('openForm', { filePath: formXmlPath, formSubView: 'design', forceReload: true })
            .catch(() => undefined);
        } else {
          await this.hooks.runUiCommand('reloadFile', { filePath: formXmlPath }).catch(() => undefined);
        }

        return textResult({
          ok: true,
          formXmlPath,
          changes,
          itemsCount: model.childItems.length,
          attributesCount: model.attributes.length,
          commandsCount: model.commands.length,
        });
      }

      case 'nexo_create_metadata_object': {
        this.ensureWritesAllowed();
        const category = String(args.category ?? '').trim() as MetadataCategoryKey;
        const objName = String(args.name ?? '').trim();
        if (!category || !objName) {
          return textResult('Параметры category и name обязательны', true);
        }
        const { sourceSets } = await this.getEffectiveSourceSets();
        const targetName = typeof args.sourceSet === 'string' ? args.sourceSet.trim().toLowerCase() : '';
        const ss = targetName
          ? sourceSets.find(
              (s) => s.name.toLowerCase() === targetName || (s.configName && s.configName.toLowerCase() === targetName)
            )
          : sourceSets.find((s) => s.type === 'EXTENSION') || sourceSets[0];
        if (!ss) {
          return textResult(`Набор исходников "${args.sourceSet}" не найден.`, true);
        }
        const created = await createMetadataObject(ss, category, objName);
        await this.hooks.runUiCommand('refreshProject', {}).catch(() => undefined);
        return textResult({
          ok: true,
          sourceSet: ss.name,
          created,
        });
      }

      case 'nexo_add_metadata_child': {
        this.ensureWritesAllowed();
        const objectXmlPath = this.resolveProjectPath(String(args.objectXmlPath ?? ''), true);
        if (!fs.existsSync(objectXmlPath)) {
          return textResult(`XML объекта метаданных не найден: ${objectXmlPath}`, true);
        }
        const kind = String(args.kind ?? '').trim() as Parameters<typeof addMetadataChild>[1];
        const result = await addMetadataChild(objectXmlPath, kind, {
          name: typeof args.name === 'string' ? args.name : undefined,
          synonym: typeof args.synonym === 'string' ? args.synonym : undefined,
          tabularSectionName: typeof args.tabularSectionName === 'string' ? args.tabularSectionName : undefined,
          moduleKind: typeof args.moduleKind === 'string' ? args.moduleKind : undefined,
          formPurpose: args.formPurpose as
            | 'object'
            | 'list'
            | 'choice'
            | 'folder'
            | 'folderChoice'
            | 'record'
            | 'arbitrary'
            | undefined,
          setAsDefault: typeof args.setAsDefault === 'boolean' ? args.setAsDefault : undefined,
        });
        await this.hooks.runUiCommand('refreshProject', {}).catch(() => undefined);
        return textResult({
          ok: true,
          objectXmlPath,
          kind,
          result,
        });
      }

      case 'nexo_create_extension': {
        this.ensureWritesAllowed();
        const snap = this.hooks.getUiSnapshot();
        if (!snap.projectRoot) {
          return textResult('В Nexo BSL не открыт проект.', true);
        }
        const extName = String(args.name ?? '').trim();
        const namePrefix = String(args.namePrefix ?? '').trim();
        if (!extName || !namePrefix) {
          return textResult('Параметры name и namePrefix обязательны.', true);
        }
        const defaultCfeDir = fs.existsSync(path.join(snap.projectRoot, 'src', 'cfe'))
          ? path.join(snap.projectRoot, 'src', 'cfe')
          : snap.projectRoot;
        const parentDir = args.parentDir
          ? this.resolveProjectPath(String(args.parentDir), true)
          : defaultCfeDir;
        const mainCfg = snap.sourceSets.find((s) => s.type === 'CONFIGURATION')?.absPath;
        const created = await createExtension({
          parentDir,
          folderName: typeof args.folderName === 'string' && args.folderName.trim() ? args.folderName.trim() : extName,
          name: extName,
          synonym: typeof args.synonym === 'string' ? args.synonym : extName,
          namePrefix,
          purpose: (args.purpose as 'Customization' | 'AddOn' | 'Patch') || 'Customization',
          mainConfigAbsPath: mainCfg,
        });
        await this.hooks.runUiCommand('refreshProject', {}).catch(() => undefined);
        return textResult({ ok: true, created });
      }

      case 'nexo_borrow_to_extension': {
        this.ensureWritesAllowed();
        const objectName = String(args.objectName ?? '').trim();
        const targetExtension = String(args.targetExtension ?? '').trim();
        if (!objectName || !targetExtension) {
          return textResult('Параметры objectName и targetExtension обязательны.', true);
        }
        const { sourceSets } = await this.getEffectiveSourceSets();
        const extSet = sourceSets.find(
          (s) =>
            s.type === 'EXTENSION' &&
            (s.name.toLowerCase() === targetExtension.toLowerCase() ||
              (s.configName && s.configName.toLowerCase() === targetExtension.toLowerCase()))
        );
        if (!extSet) {
          return textResult(`Расширение "${targetExtension}" не найдено среди sourceSets проекта.`, true);
        }
        const mainSet = sourceSets.find((s) => s.type === 'CONFIGURATION');
        const { obj } = await this.findMetadataObject(
          objectName,
          typeof args.category === 'string' ? args.category : undefined,
          mainSet?.name
        );
        const res = await borrowObjectToExtension({
          sourceObj: obj,
          targetExtAbsPath: extSet.absPath,
          targetExtName: extSet.configName || extSet.name,
          formName: typeof args.formName === 'string' ? args.formName : undefined,
        });
        await this.hooks.runUiCommand('refreshProject', {}).catch(() => undefined);
        return textResult(res, !res.ok);
      }

      case 'nexo_git_status': {
        const snap = this.hooks.getUiSnapshot();
        if (!snap.projectRoot) {
          return textResult('В Nexo BSL не открыт проект.', true);
        }
        const st = await gitGetStatus(snap.projectRoot);
        return textResult(st);
      }

      case 'nexo_1c_action': {
        this.ensureOneCAllowed();
        const snap = this.hooks.getUiSnapshot();
        const oneCSettings = snap.oneCSettings;
        if (!oneCSettings || !oneCSettings.platformExePath) {
          return textResult(
            'В настройках Nexo BSL не указан путь к платформе 1С (1cv8.exe). Откройте Настройки 1С в редакторе.',
            true
          );
        }
        const action = String(args.action ?? '');
        const extName =
          typeof args.extensionName === 'string' && args.extensionName.trim()
            ? args.extensionName.trim()
            : oneCSettings.extensionName;
        const dirPath =
          typeof args.dirPath === 'string' && args.dirPath.trim()
            ? this.resolveProjectPath(args.dirPath, false)
            : oneCSettings.extensionSourcePath;

        if (action === 'check-config') {
          const res = await runMainConfigAction(oneCSettings, 'check-config', dirPath || undefined);
          return textResult(res, !res.ok);
        }
        if (action === 'check-extension') {
          if (!extName) return textResult('Укажите extensionName', true);
          const res = await runExtensionAction(oneCSettings, 'check-config', { extensionName: extName });
          return textResult(res, !res.ok);
        }
        if (action === 'load-extension-xml') {
          if (!extName || !dirPath) return textResult('Укажите extensionName и dirPath (папка XML расширения)', true);
          const res = await runExtensionAction(oneCSettings, 'load-xml', { extensionName: extName, dirPath });
          return textResult(res, !res.ok);
        }
        if (action === 'dump-extension-cfe') {
          const settingsCopy = {
            ...oneCSettings,
            extensionName: extName || oneCSettings.extensionName,
            extensionSourcePath: dirPath || oneCSettings.extensionSourcePath,
            cfeOutputPath:
              typeof args.filePath === 'string' && args.filePath.trim()
                ? path.resolve(args.filePath.trim())
                : oneCSettings.cfeOutputPath,
          };
          const res = await exportExtensionToCfe(settingsCopy);
          return textResult(res, !res.ok);
        }
        if (action === 'load-partial') {
          if (!snap.projectRoot) return textResult('Нет открытого проекта', true);
          const plan = await collectPartialLoadPlan(snap.projectRoot, snap.sourceSets);
          if (plan.length === 0) {
            return textResult({ ok: true, message: 'Нет изменённых файлов для частичной загрузки.' });
          }
          const targets = plan.map((p) => ({
            name: p.name,
            sourcePath: p.sourcePath,
            isExtension: p.isExtension,
            files: p.files,
          }));
          const res = await loadPartialFilesToDb(oneCSettings, targets);
          return textResult(res, !res.ok);
        }
        if (action === 'launch-enterprise') {
          const res = await launchOneCEnterprise(oneCSettings, 'enterprise');
          return textResult(res, !res.ok);
        }
        return textResult(`Неизвестное действие 1С: ${action}`, true);
      }

      case 'nexo_debug_status': {
        const dbg = this.hooks.getDebugSession?.();
        if (!dbg) {
          return textResult({ available: false, status: 'idle', message: 'Отладчик не инициализирован' });
        }
        const state = dbg.getState();
        const includeLocals = args.includeLocals !== false;
        let locals: unknown = undefined;
        if (includeLocals && state.status === 'paused') {
          try {
            locals = await dbg.evalLocalVariables();
          } catch (err) {
            locals = { ok: false, error: String(err) };
          }
        }
        return textResult({
          state,
          ...(locals !== undefined ? { locals } : {}),
        });
      }

      default:
        return textResult(`Unknown MCP tool: ${name}`, true);
    }
  }
}
