const { test } = require('node:test');
const assert = require('node:assert/strict');
const child = require('node:child_process');
const logger = require('../dist-electron/logger');
const { launchOneCEnterprise } = require('../dist-electron/oneCRunner');

for (const fail of [false, true]) {
  test(fail ? 'failed XML load stops debug launch' : 'load and update each extension before debug', async t => {
    const calls = [];
    t.mock.method(logger, 'writeAppLog', () => {});
    t.mock.method(child, 'execFile', (_, args, options, done) => {
      calls.push(args.slice(0, args.indexOf('/DisableStartupDialogs')));
      done(fail ? { code: 1 } : null, '', '');
    });
    t.mock.method(child, 'spawn', (_, args) => {
      calls.push(args);
      return { unref() {} };
    });
    const settings = {
      platformExePath: process.execPath, connectionType: 'file', infobasePath: 'test',
      userName: '', password: '', extraArgs: '', autoLoadToDbBeforeRun: true,
    };
    const extensions = ['A','B','C','D'].map(name => ({ name, sourcePath: __dirname }));
    const result = await launchOneCEnterprise(settings, 'debug', extensions);
    assert.equal(result.ok, !fail);
    const expected = extensions.flatMap(({name}) => [
      ['DESIGNER','/F','test','/LoadConfigFromFiles',__dirname,'-Extension',name,'/UpdateDBCfg'],
    ]);
    expected.push(['ENTERPRISE','/F','test','/Debug']);
    assert.deepEqual(calls, fail ? expected.slice(0, 1) : expected);
  });
}

const fs = require('node:fs');
const path = require('node:path');
const { loadDirtyExtensionsBeforeDebug } = require('../dist-electron/oneCRunner');

for (const scenario of [
  { label: 'new extension', probe: 'missing', partial: false },
  { label: 'existing extension', probe: 'found', partial: true },
  { label: 'no changes identified', files: [], partial: false },
  { label: 'full mode', mode: 'full', partial: false },
  { label: 'unknown probe error stops the load', probe: 'error', fail: true },
  { label: 'failed partial load never retries as full', probe: 'found', partial: true, fail: true },
]) {
  test(scenario.label, async t => {
    const loads = [];
    let snapshot;
    let list;
    t.mock.method(logger, 'writeAppLog', () => {});
    t.mock.method(child, 'execFile', (_, args, options, done) => {
      if (args.includes('/DumpCfg')) {
        snapshot = args[args.indexOf('/DumpCfg') + 1];
        if (scenario.probe === 'found') {
          fs.writeFileSync(snapshot, 'test');
          return done(null, '', '');
        }
        const reason = scenario.probe === 'missing'
          ? 'Операция не может быть выполнена, так как расширение конфигурации с указанным именем не найдено: Тест'
          : 'Ошибка подключения';
        fs.writeFileSync(args[args.indexOf('/Out') + 1], reason);
        return done({ code: 1 }, '', '');
      }
      loads.push(args.includes('-listFile'));
      if (args.includes('-listFile')) {
        list = args[args.indexOf('-listFile') + 1];
        assert.equal(fs.readFileSync(list, 'utf8').trim(), path.basename(__filename));
      }
      done(scenario.fail ? { code: 1 } : null, '', '');
    });
    const result = await loadDirtyExtensionsBeforeDebug({
      platformExePath: process.execPath, connectionType: 'file', infobasePath: 'test',
      userName: '', password: '', autoLoadToDbBeforeRun: true, loadFilesMode: scenario.mode,
    }, [{ name: 'Тест', sourcePath: __dirname, files: scenario.files ?? [path.basename(__filename)] }]);
    assert.equal(result.ok, !scenario.fail);
    assert.equal(Boolean(snapshot), Boolean(scenario.probe));
    assert.deepEqual(loads, scenario.probe === 'error' ? [] : [scenario.partial]);
    if (snapshot) assert.equal(fs.existsSync(path.dirname(snapshot)), false);
    if (list) assert.equal(fs.existsSync(list), false);
  });
}
