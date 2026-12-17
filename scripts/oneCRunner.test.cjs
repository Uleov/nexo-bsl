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
