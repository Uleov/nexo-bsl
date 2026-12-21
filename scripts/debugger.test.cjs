const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DebugModuleResolver, MODULE_PROPERTY_IDS } = require('../dist-electron/debugModuleResolver');
const { translateTargetType } = require('../dist-electron/debugClient');

test('DebugModuleResolver resolves main config and extension modules and reverse-maps stack frames', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nexo-dbg-test-'));
  try {
    const cfgDir = path.join(tmp, 'cf');
    const extDir = path.join(tmp, 'ext1');
    fs.mkdirSync(path.join(cfgDir, 'Ext'), { recursive: true });
    fs.mkdirSync(path.join(cfgDir, 'CommonModules', 'ТестМодуль', 'Ext'), { recursive: true });
    fs.mkdirSync(path.join(cfgDir, 'Catalogs', 'Валюты', 'Ext'), { recursive: true });
    fs.mkdirSync(path.join(cfgDir, 'Catalogs', 'Валюты', 'Forms', 'ФормаЭлемента', 'Ext', 'Form'), { recursive: true });
    fs.mkdirSync(path.join(extDir, 'Documents', 'Заказ', 'Ext'), { recursive: true });

    fs.writeFileSync(
      path.join(cfgDir, 'Configuration.xml'),
      '<MetaDataObject><Configuration uuid="11111111-1111-4111-8111-111111111111"><Properties><Name>Тест</Name></Properties></Configuration></MetaDataObject>'
    );
    fs.writeFileSync(path.join(cfgDir, 'Ext', 'ManagedApplicationModule.bsl'), '// app');
    fs.writeFileSync(
      path.join(cfgDir, 'CommonModules', 'ТестМодуль.xml'),
      '<MetaDataObject><CommonModule uuid="22222222-2222-4222-8222-222222222222"/></MetaDataObject>'
    );
    fs.writeFileSync(path.join(cfgDir, 'CommonModules', 'ТестМодуль', 'Ext', 'Module.bsl'), '// cm');
    fs.writeFileSync(
      path.join(cfgDir, 'Catalogs', 'Валюты.xml'),
      '<MetaDataObject><Catalog uuid="33333333-3333-4333-8333-333333333333"/></MetaDataObject>'
    );
    fs.writeFileSync(path.join(cfgDir, 'Catalogs', 'Валюты', 'Ext', 'ObjectModule.bsl'), '// obj');
    fs.writeFileSync(
      path.join(cfgDir, 'Catalogs', 'Валюты', 'Forms', 'ФормаЭлемента.xml'),
      '<MetaDataObject><Form uuid="44444444-4444-4444-8444-444444444444"/></MetaDataObject>'
    );
    fs.writeFileSync(path.join(cfgDir, 'Catalogs', 'Валюты', 'Forms', 'ФормаЭлемента', 'Ext', 'Form', 'Module.bsl'), '// form');

    fs.writeFileSync(
      path.join(extDir, 'Configuration.xml'),
      '<MetaDataObject><Configuration uuid="55555555-5555-4555-8555-555555555555"><Properties><Name>МоеРасш</Name></Properties></Configuration></MetaDataObject>'
    );
    fs.writeFileSync(
      path.join(extDir, 'Documents', 'Заказ.xml'),
      '<MetaDataObject><Document uuid="66666666-6666-4666-8666-666666666666"/></MetaDataObject>'
    );
    fs.writeFileSync(path.join(extDir, 'Documents', 'Заказ', 'Ext', 'ObjectModule.bsl'), '// ext doc');

    const resolver = new DebugModuleResolver();
    resolver.setSourceSets([
      { name: 'cf', type: 'CONFIGURATION', path: 'cf', absPath: cfgDir, configName: 'Тест', configSynonym: 'Тест', vendor: '', version: '', isSupportLocked: false },
      { name: 'ext1', type: 'EXTENSION', path: 'ext1', absPath: extDir, configName: 'МоеРасш', configSynonym: 'МоеРасш', vendor: '', version: '', isSupportLocked: false },
    ]);

    const cm = await resolver.resolveFromFile(path.join(cfgDir, 'CommonModules', 'ТестМодуль', 'Ext', 'Module.bsl'));
    assert.equal(cm.objectId, '22222222-2222-4222-8222-222222222222');
    assert.equal(cm.propertyId, MODULE_PROPERTY_IDS.COMMON_MODULE);
    assert.equal(cm.moduleType, 'ConfigModule');

    const form = await resolver.resolveFromFile(path.join(cfgDir, 'Catalogs', 'Валюты', 'Forms', 'ФормаЭлемента', 'Ext', 'Form', 'Module.bsl'));
    assert.equal(form.objectId, '44444444-4444-4444-8444-444444444444');
    assert.equal(form.propertyId, MODULE_PROPERTY_IDS.FORM_MODULE);

    const extDoc = await resolver.resolveFromFile(path.join(extDir, 'Documents', 'Заказ', 'Ext', 'ObjectModule.bsl'));
    assert.equal(extDoc.objectId, '66666666-6666-4666-8666-666666666666');
    assert.equal(extDoc.propertyId, MODULE_PROPERTY_IDS.OBJECT_MODULE);
    assert.equal(extDoc.moduleType, 'ExtensionModule');
    assert.equal(extDoc.extensionName, 'МоеРасш');

    const revPath = await resolver.resolveFromStackFrame(
      '33333333-3333-4333-8333-333333333333',
      MODULE_PROPERTY_IDS.OBJECT_MODULE,
      '',
      'Справочник.Валюты.МодульОбъекта.ПриЗаписи(Отказ = Ложь)'
    );
    assert.equal(path.resolve(revPath), path.resolve(path.join(cfgDir, 'Catalogs', 'Валюты', 'Ext', 'ObjectModule.bsl')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('translateTargetType maps known 1C target types to Russian labels', () => {
  assert.equal(translateTargetType('ManagedClient'), 'Тонкий клиент');
  assert.equal(translateTargetType('ServerEmulation'), 'Серверный контекст файловой базы');
  assert.equal(translateTargetType('JOB'), 'Фоновое задание');
  assert.equal(translateTargetType('HTTPService'), 'HTTP-сервис');
});
