const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { openProject, indexSourceSet } = require('../dist-electron/oneCParser');

test('supplier rules are independent of root permissions', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexo-support-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, 'Ext'));
  await fs.mkdir(path.join(dir, 'Catalogs'));
  const xml = (type, id) =>
    `<MetaDataObject><${type} uuid="${id}"><Properties><Vendor>1С</Vendor></Properties></${type}></MetaDataObject>`;
  const root = randomUUID();
  await fs.writeFile(path.join(dir, 'Configuration.xml'), xml('Configuration', root));
  const ids = { Locked: randomUUID(), Editable: randomUUID(), Detached: randomUUID(), Local: randomUUID(), Invalid: '' };
  for (const [name, id] of Object.entries(ids)) {
    await fs.writeFile(path.join(dir, 'Catalogs', name + '.xml'), xml('Catalog', id.toUpperCase()));
  }
  const file = path.join(dir, 'Ext', 'ParentConfigurations.bin');
  const row = (rule, id) => [rule, 0, id, id].join(',');
  const dump = rule => '\uFEFF{6,0,1,' + randomUUID() + ',0,' + randomUUID() +
    ',"1","Test, ""Vendor""","Demo",4,' +
    [row(rule, root), row(0, ids.Locked), row(1, ids.Editable), row(2, ids.Detached)].join(',') + ',0,0}';
  async function read() {
    const [ss] = (await openProject(dir)).sourceSets;
    const objects = (await indexSourceSet(ss)).flatMap(c => c.objects);
    return [ss.isSupportLocked, Object.fromEntries(objects.map(o => [o.name, o.isLocked]))];
  }
  assert.equal((await read())[0], false);
  for (const rule of [0, 1]) {
    await fs.writeFile(file, dump(rule));
    assert.deepEqual(await read(), [rule === 0, {
      Locked: true, Editable: false, Detached: false, Local: false, Invalid: true,
    }]);
  }
  for (const invalid of [dump(1).slice(0, -60), dump(1).replace('{6,', '{9,')]) {
    await fs.writeFile(file, invalid);
    const [locked, objects] = await read();
    assert.ok(locked && Object.values(objects).every(Boolean));
  }
});
