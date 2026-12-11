import { XMLBuilder, XMLParser } from 'fast-xml-parser';

export type OrderedXmlNode = Record<string, unknown> & {
  ':@'?: Record<string, string>;
  '#text'?: string | number | boolean;
};

/**
 * Strips UTF-8 BOM and any leading XML declarations (including duplicates
 * from previously corrupted saves) before passing to fast-xml-parser.
 */
export function sanitizeXmlForParse(raw: string): string {
  let s = raw.replace(/^\uFEFF+/, '');
  // Strip one or more leading <?xml ...?> declarations (with optional BOM/whitespace between them)
  const declRe = /^[\s\uFEFF]*<\?xml[\s\S]*?\?>[\s\uFEFF]*/i;
  while (declRe.test(s)) {
    s = s.replace(declRe, '');
  }
  return s;
}

/**
 * Recursively strips indentation-only #text nodes from container elements
 * so XMLBuilder(format: true) never multiplies blank lines on repeated saves.
 */
export function stripFormattingWhitespace(nodes: OrderedXmlNode[]): OrderedXmlNode[] {
  const result: OrderedXmlNode[] = [];
  const hasElementSibling = nodes.some((n) =>
    Object.keys(n).some((k) => k !== ':@' && k !== '#text' && k !== '?xml')
  );
  for (const node of nodes) {
    if ('?xml' in node) continue;
    const keys = Object.keys(node);
    const isTextOnly = keys.every((k) => k === '#text' || k === ':@');
    if (isTextOnly && typeof node['#text'] === 'string') {
      if (hasElementSibling && /^\s*$/.test(node['#text'])) {
        continue;
      }
      result.push(node);
      continue;
    }
    for (const k of keys) {
      if (k !== ':@' && k !== '#text' && Array.isArray(node[k])) {
        node[k] = stripFormattingWhitespace(node[k] as OrderedXmlNode[]);
      }
    }
    result.push(node);
  }
  return result;
}

export function parseOrderedXml(parser: XMLParser, raw: string): OrderedXmlNode[] {
  const clean = sanitizeXmlForParse(raw);
  const ast = parser.parse(clean) as OrderedXmlNode[];
  return stripFormattingWhitespace(ast);
}

/**
 * Serializes ordered AST to clean 1C-compatible UTF-8 XML with BOM and a single XML declaration.
 */
export function buildOrderedXml(builder: XMLBuilder, ast: OrderedXmlNode[]): string {
  const cleanedAst = stripFormattingWhitespace(ast);
  let out = String(builder.build(cleanedAst));
  out = sanitizeXmlForParse(out).trimStart();
  return `<?xml version="1.0" encoding="UTF-8"?>\r\n${out}`;
}
