const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { loadFormModel, saveFormModel } = require('../dist-electron/formXml');
const { openProject } = require('../dist-electron/oneCParser');

test('dynamic list query survives editing without losing fields or settings', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexo-query-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'Form.xml');
  await fs.writeFile(file, `<Form xmlns:xsi="urn:xsi" xmlns:v8="urn:v8" xmlns:d="urn:fields">
    <Attributes><Attribute name="List" id="1"><Type><v8:Type>cfg:DynamicList</v8:Type></Type>
    <Settings xsi:type="DynamicList"><ManualQuery>true</ManualQuery><DynamicDataRead>true</DynamicDataRead>
    <QueryText>SELECT 1</QueryText><Field><d:dataPath>Code</d:dataPath><d:field>T.Code</d:field></Field>
    <MainTable>Catalog.Test</MainTable></Settings></Attribute></Attributes></Form>`);
  const model = await loadFormModel(file, '');
  const list = model.attributes[0].dynamicList;
  assert.equal(list.query, 'SELECT 1');
  assert.deepEqual(list.fields, [{ path: 'Code', field: 'T.Code' }]);
  list.query = 'SELECT T.Code\nFROM Catalog.Test T WHERE T.Code < &Param';
  const xml = await saveFormModel(model);
  assert.match(xml, /<DynamicDataRead>true<\/DynamicDataRead>/);
  assert.deepEqual((await loadFormModel(file, '')).attributes[0].dynamicList, list);
});

test('root menu discovers existing modules even on a locked configuration', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexo-modules-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, 'Configuration.xml'), '<MetaDataObject><Configuration/></MetaDataObject>');
  await fs.mkdir(path.join(dir, 'Ext'));
  for (const name of ['SessionModule.bsl', 'ManagedApplicationModule.bsl', 'ParentConfigurations.bin']) {
    await fs.writeFile(path.join(dir, 'Ext', name), '');
  }
  const [ss] = (await openProject(dir)).sourceSets;
  assert.equal(ss.isSupportLocked, true);
  assert.deepEqual(ss.rootModules.map(m => path.basename(m.path)), ['ManagedApplicationModule.bsl', 'SessionModule.bsl']);
});
