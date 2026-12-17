const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { openProject, discoverLocalExtensions, indexSourceSet } = require('../dist-electron/oneCParser');

async function demo() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'NexoLayout-'));
  async function put(name, xml) {
    const file = path.join(dir, 'src', name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, '<MetaDataObject>' + xml + '</MetaDataObject>');
  }
  const config = (name, ext = false) => '<Configuration><Properties><Name>' + name + '</Name>' +
    (ext ? '<ConfigurationExtensionPurpose>AddOn</ConfigurationExtensionPurpose>' : '') +
    '</Properties></Configuration>';
  await put('cf/Configuration.xml', config('Demo'));
  await put('cf/Catalogs/Products.xml', '<Catalog><Properties><Name>Products</Name></Properties></Catalog>');
  for (const name of ['First', 'Second']) await put('cfe/' + name + '/Configuration.xml', config(name, true));
  await put('epf/Import/Import.xml', '<ExternalDataProcessor/>');
  await put('erf/Sales.xml', '<ExternalReport/>');
  return dir;
}

if (process.argv.includes('--demo')) {
  demo().then(dir => console.log(dir));
} else {
  for (const folder of ['.', 'src']) {
    test('detect cf/cfe/epf/erf from ' + folder, async t => {
      const dir = await demo();
      t.after(() => fs.rm(dir, { recursive: true, force: true }));
      const root = path.join(dir, folder);
      const { sourceSets } = await openProject(root);
      const extensions = await discoverLocalExtensions(root);
      assert.deepEqual([sourceSets.map(s => s.externalKind || s.type).sort(), extensions.length],
        [['CONFIGURATION', 'EXTENSION', 'EXTENSION', 'epf', 'erf'], 2]);
      const categories = await indexSourceSet(sourceSets[0]);
      assert.equal(categories.find(c => c.key === 'Catalogs').objects[0].name, 'Products');
      assert.equal(new Set(sourceSets.map(s => s.name)).size, 5);
    });
  }
  test('explicit YAML selects only declared configurations', async t => {
    const dir = await demo();
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    await fs.writeFile(path.join(dir, 'v8project.yaml'), 'format: DESIGNER\nsource-set:\n  - name: Custom\n    type: CONFIGURATION\n    path: src/cf\n');
    const { sourceSets } = await openProject(dir);
    assert.deepEqual(sourceSets.filter(s => s.type !== 'EXTERNAL').map(s => s.name), ['Custom']);
  });
}
