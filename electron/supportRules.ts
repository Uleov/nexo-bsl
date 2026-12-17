import fs from 'fs/promises';
import path from 'path';

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const quoted = '"(?:[^"]|"")*"';
const header = new RegExp(
  '^\\{6,0,1,' + uuid + ',0,' + uuid + ',' + quoted + ',' + quoted + ',' + quoted + ',(\\d+),', 'i'
);
const objectId = new RegExp('<MetaDataObject\\b[^>]*>\\s*<[\\w:]+\\b[^>]*?\\suuid=["\x27](' + uuid + ')["\x27]', 'i');

export function metadataId(head: string): string | undefined {
  return objectId.exec(head)?.[1].toLowerCase();
}

// Hierarchical dump, format 6, one supplier. Each row starts with the
// user rule, then supplier rule and the two object IDs.
export function parseSupport(text: string): Set<string> | null {
  const data = text.trim();
  const match = header.exec(data);
  if (!match || !data.endsWith('}')) return null;
  const count = Number(match[1]);
  if (!count) return null;
  const row = new RegExp('([012]),(\\d+),(' + uuid + '),(' + uuid + '),', 'iy');
  row.lastIndex = match[0].length;
  const locked = new Set<string>();
  for (let i = 0; i < count; i++) {
    const record = row.exec(data);
    if (!record) return null;
    if (record[1] === '0') {
      locked.add(record[3].toLowerCase());
      locked.add(record[4].toLowerCase());
    }
  }
  // Never classify objects as local from a partial table.
  if (!/^\d+(?:,\d+)*\}$/.test(data.slice(row.lastIndex))) return null;
  return locked;
}

// undefined: no supplier file. null: present but unreadable or unsupported.
export async function loadSupport(dir: string): Promise<Set<string> | null | undefined> {
  try {
    return parseSupport(await fs.readFile(path.join(dir, 'Ext', 'ParentConfigurations.bin'), 'utf8'));
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : null;
  }
}
